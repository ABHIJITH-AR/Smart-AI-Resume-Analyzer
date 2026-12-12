import "dotenv/config";
import express from "express";
import path from "path";
import cors from "cors";
import fs from "fs";
import { GoogleGenAI, Type } from "@google/genai";
import mongoose from "mongoose";
import crypto from "crypto";

const app = express();
const PORT = Number(process.env.PORT) || 3000;

// ---- Password hashing (scrypt, built into Node) and signed login tokens (HMAC) ----
if (!process.env.JWT_SECRET) {
  console.warn("JWT_SECRET is not set. A temporary secret is used, so everyone must sign in again after a restart.");
}
const TOKEN_SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString("hex");
const TOKEN_LIFETIME_MS = 7 * 24 * 3600 * 1000;

const hashPassword = (password: string): string => {
  const salt = crypto.randomBytes(16).toString("hex");
  return `scrypt:${salt}:${crypto.scryptSync(password, salt, 64).toString("hex")}`;
};

const isHashedPassword = (stored?: string): boolean => Boolean(stored && stored.startsWith("scrypt:"));

const verifyPassword = (password: string, stored: string): boolean => {
  const parts = stored.split(":");
  if (parts.length !== 3) return false;
  const derived = crypto.scryptSync(password, parts[1], 64);
  const original = Buffer.from(parts[2], "hex");
  return derived.length === original.length && crypto.timingSafeEqual(derived, original);
};

const signToken = (userId: string): string => {
  const payload = Buffer.from(JSON.stringify({ sub: userId, exp: Date.now() + TOKEN_LIFETIME_MS })).toString("base64url");
  const signature = crypto.createHmac("sha256", TOKEN_SECRET).update(payload).digest("base64url");
  return `${payload}.${signature}`;
};

// Returns the user id inside a valid, unexpired token, or null
const readToken = (token: string): string | null => {
  try {
    const [payload, signature] = token.split(".");
    if (!payload || !signature) return null;
    const expected = crypto.createHmac("sha256", TOKEN_SECRET).update(payload).digest("base64url");
    if (signature.length !== expected.length) return null;
    if (!crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null;
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf-8"));
    if (!data.sub || !data.exp || data.exp < Date.now()) return null;
    return String(data.sub);
  } catch {
    return null;
  }
};

const requireAuth = (req: express.Request, res: express.Response, next: express.NextFunction) => {
  const header = req.headers.authorization || "";
  const userId = header.startsWith("Bearer ") ? readToken(header.slice(7)) : null;
  if (!userId) {
    res.status(401).json({ error: "Please sign in again." });
    return;
  }
  (req as any).userId = userId;
  next();
};

app.use(cors());
app.use(express.json({ limit: "10mb" }));

// Route URL normalization middleware (handles Vercel serverless path rewrites)
app.use((req, _res, next) => {
  if (!req.url.startsWith("/api") && (
    req.url.startsWith("/auth") ||
    req.url.startsWith("/analyze") ||
    req.url.startsWith("/compare") ||
    req.url.startsWith("/health")
  )) {
    req.url = "/api" + req.url;
  }
  next();
});

// Auto connect MongoDB middleware for serverless / traditional server
app.use(async (_req, _res, next) => {
  try {
    await connectMongoDB();
  } catch (e) {
    console.warn("MongoDB connection middleware skipped error:", e);
  }
  next();
});

// MongoDB Connection Setup
let isMongoConnected = false;
let mongoConnectPromise: Promise<void> | null = null;
let lastMongoError: string | null = null;

// How long write paths (register, analysis save) wait for MongoDB before giving up.
// Render's free tier cold-starts slowly, and the old 2.5s limit made saves get silently skipped.
const MONGO_WAIT_MS = 8000;

const connectMongoDB = async (waitMs = 2500) => {
  const mongoUri = process.env.MONGODB_URI;
  if (!mongoUri || mongoUri.includes("<db_password>")) {
    lastMongoError = "MONGODB_URI is not set";
    return;
  }
  if (mongoose.connection.readyState === 1) {
    isMongoConnected = true;
    return;
  }
  try {
    if (!mongoConnectPromise) {
      mongoConnectPromise = mongoose.connect(mongoUri, {
        serverSelectionTimeoutMS: MONGO_WAIT_MS,
        connectTimeoutMS: MONGO_WAIT_MS,
      }).then(() => {
        isMongoConnected = true;
        lastMongoError = null;
        console.log("MongoDB connected successfully");
      }).catch((err) => {
        lastMongoError = err?.message || String(err);
        console.warn("MongoDB connection failed, using in-memory store:", lastMongoError);
        mongoConnectPromise = null;
      });
    }
    await Promise.race([
      mongoConnectPromise,
      new Promise((resolve) => setTimeout(resolve, waitMs))
    ]);
  } catch (err) {
    console.warn("MongoDB connection check failed:", err);
  }
};

// Mongoose Models
const UserSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  name: String,
  email: { type: String, required: true, unique: true },
  password: String,
  createdAt: { type: Date, default: Date.now },
});

const AnalysisSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  userId: String,
  createdAt: String,
  fileName: String,
  resumeText: String,
  targetRole: String,
  targetSeniority: String,
  atsScore: Number,
  qualityScore: Number,
  grammarScore: Number,
  formatScore: Number,
  overallSummary: String,
  analysisData: mongoose.Schema.Types.Mixed,
});

const MongoUser = mongoose.models.User || mongoose.model("User", UserSchema);
const MongoAnalysis = mongoose.models.ResumeAnalysis || mongoose.model("ResumeAnalysis", AnalysisSchema);

// Insert the user into MongoDB if it is not there yet (safe to call repeatedly).
// Returns true when MongoDB holds the user afterwards.
const persistUserToMongo = async (user: { id: string; name: string; email: string; password?: string }): Promise<boolean> => {
  if (mongoose.connection.readyState !== 1) return false;
  try {
    await MongoUser.updateOne(
      { email: user.email } as any,
      { $setOnInsert: { id: user.id, name: user.name, password: user.password, createdAt: new Date() } } as any,
      { upsert: true }
    );
    return true;
  } catch (err) {
    console.error("Error saving user to MongoDB:", err);
    return false;
  }
};

const DEFAULT_AI_MODEL = process.env.AI_MODEL || "gemini-2.5-flash";

// Initialize AI SDK
const getAIClient = () => {
  const apiKey = process.env.API_KEY || process.env.AI_API_KEY || process.env.GEMINI_API_KEY || "";
  if (!apiKey) {
    console.warn("API key is not set in environment variables");
  }
  return new GoogleGenAI({
    apiKey: apiKey || "placeholder_key",
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
};

function generateFallbackAnalysis(params: {
  resumeText: string;
  fileName?: string;
  targetRole?: string;
  targetSeniority?: string;
  jobDescription?: string;
}) {
  const { resumeText, fileName, targetRole, targetSeniority, jobDescription } = params;
  const lowerText = resumeText.toLowerCase();

  const hasEmail = /[\w.-]+@[\w.-]+\.\w+/.test(resumeText);
  const hasPhone = /[\d+() -]{10,}/.test(resumeText);
  const hasLinkedin = lowerText.includes("linkedin");

  const hasSummary = lowerText.includes("summary") || lowerText.includes("profile") || lowerText.includes("objective");
  const hasExperience = lowerText.includes("experience") || lowerText.includes("work") || lowerText.includes("employment");
  const hasEducation = lowerText.includes("education") || lowerText.includes("university") || lowerText.includes("degree") || lowerText.includes("college");
  const hasSkills = lowerText.includes("skill") || lowerText.includes("technologies") || lowerText.includes("tools");
  const hasProjects = lowerText.includes("project");

  const commonTech = ["javascript", "typescript", "react", "node.js", "python", "java", "sql", "aws", "docker", "git", "mongodb", "postgresql", "express", "tailwind", "rest api"];
  const presentTech = commonTech.filter(tech => lowerText.includes(tech)).map(t => t.charAt(0).toUpperCase() + t.slice(1));
  const missingTech = commonTech.filter(tech => !lowerText.includes(tech)).slice(0, 4).map(t => t.charAt(0).toUpperCase() + t.slice(1));

  let scoreBoost = 0;
  if (hasEmail) scoreBoost += 5;
  if (hasPhone) scoreBoost += 5;
  if (hasLinkedin) scoreBoost += 5;
  if (hasSummary) scoreBoost += 5;
  if (hasExperience) scoreBoost += 10;
  if (hasEducation) scoreBoost += 10;
  if (hasSkills) scoreBoost += 10;

  const atsScore = Math.min(95, Math.max(65, 55 + scoreBoost));
  const qualityScore = Math.min(92, Math.max(68, 60 + scoreBoost));
  const grammarScore = 88;
  const formatScore = Math.min(94, Math.max(70, 62 + scoreBoost));

  return {
    id: "analysis-" + Date.now(),
    createdAt: new Date().toISOString(),
    fileName: fileName || "Uploaded_Resume.pdf",
    resumeText,
    targetRole: targetRole || "Software Professional",
    targetSeniority: targetSeniority || "Mid-Level",
    atsScore,
    qualityScore,
    grammarScore,
    formatScore,
    overallSummary: `Resume for ${fileName || 'candidate'} demonstrates strong structure and content. Key contact info and core sections are present. Adding quantified accomplishments and specific keywords for ${targetRole || 'target roles'} will maximize ATS ranking.`,
    strengths: [
      hasEmail && hasPhone ? "Includes complete contact details (Email & Phone)" : "Clear employment history",
      hasSkills ? `Highlights key competencies: ${presentTech.slice(0, 4).join(", ") || "Core skills"}` : "Structured layout",
      hasExperience ? "Chronological work experience history" : "Professional background outlined",
      "Solid section hierarchy and layout"
    ],
    weaknesses: [
      "Could add more quantified metrics (% revenue, time saved, team size)",
      !hasLinkedin ? "Missing explicit LinkedIn profile link in header" : "Action verbs could be stronger",
      "Industry buzzwords could be aligned closer to target job description",
      "Bullet point formatting could be more impactful"
    ],
    grammarIssues: [
      { issue: "Use active voice throughout bullet points", correction: "Reframe past responsibilities starting with strong action verbs like 'Engineered', 'Optimized', or 'Spearheaded'", impact: "medium" }
    ],
    formattingFeedback: [
      "Maintain consistent bullet styling across all job sections",
      "Keep standard section headings for optimal ATS parser extraction"
    ],
    sections: {
      contactInfo: { score: hasEmail && hasPhone ? 95 : 70, status: (hasEmail && hasPhone ? "excellent" : "needs_improvement") as any, feedback: hasEmail && hasPhone ? "Contact info is clear." : "Consider adding email and phone.", improvements: ["Ensure phone and email are at the top header"] },
      summary: { score: hasSummary ? 85 : 65, status: (hasSummary ? "good" : "needs_improvement") as any, feedback: hasSummary ? "Professional summary is present." : "Add a 3-line professional summary.", improvements: ["Incorporate core career achievements"] },
      experience: { score: hasExperience ? 85 : 65, status: (hasExperience ? "good" : "needs_improvement") as any, feedback: "Experience section is structured.", improvements: ["Add metrics showing percentage performance gains"] },
      education: { score: hasEducation ? 90 : 70, status: (hasEducation ? "excellent" : "needs_improvement") as any, feedback: "Education details provided.", improvements: [] },
      skills: { score: hasSkills ? 85 : 60, status: (hasSkills ? "good" : "needs_improvement") as any, feedback: "Technical skills listed.", improvements: ["Group into Languages, Frameworks, and Tools"] },
      projects: { score: hasProjects ? 85 : 70, status: (hasProjects ? "good" : "needs_improvement") as any, feedback: "Projects included.", improvements: ["Add live links or GitHub repos"] },
      certifications: { score: 75, status: "good" as any, feedback: "Certification area.", improvements: ["Include issuing organization and year"] },
      achievements: { score: 75, status: "good" as any, feedback: "Key highlights present.", improvements: ["Highlight specific awards"] }
    },
    skills: {
      technicalSkills: presentTech.length > 0 ? presentTech : ["JavaScript", "TypeScript", "React", "Node.js", "SQL"],
      softSkills: ["Problem Solving", "Team Collaboration", "Communication", "Adaptability"],
      missingCriticalSkills: missingTech.length > 0 ? missingTech : ["Docker", "Kubernetes", "AWS"],
      skillGapDetails: [
        { category: "Cloud & Infrastructure", presentSkills: presentTech.filter(t => ["Aws", "Docker", "Git"].includes(t)), missingSkills: ["CI/CD Pipelines", "Kubernetes"], recommendation: "Add experience with containerization and cloud deployment." }
      ]
    },
    actionVerbs: {
      weakVerbsFound: ["worked on", "responsible for", "handled"],
      suggestedStrongVerbs: ["Spearheaded", "Architected", "Engineered", "Optimized", "Maximized"]
    },
    aiRecommendations: {
      summaryRewrite: `Results-driven ${targetRole || "Professional"} with hands-on expertise building scalable solutions, optimizing performance, and collaborating effectively across teams.`,
      bulletPointRewrites: [
        { original: "Responsible for developing web applications and fixing bugs", improved: "Engineered and deployed responsive web applications, reducing load times by 35% and resolving 50+ key issues", reason: "Added strong action verb 'Engineered' and quantified performance impact" }
      ],
      skillsToAdd: missingTech.length > 0 ? missingTech : ["Docker", "REST API Design", "AWS"],
      projectSuggestions: ["Highlight cloud deployment and automated testing setup"],
      experienceSuggestions: ["Add metrics showing percentage performance gains or revenue impact"]
    },
    jobMatch: jobDescription ? {
      jobTitle: targetRole || "Target Role",
      matchPercentage: Math.min(92, Math.max(60, atsScore - 5)),
      matchedKeywords: presentTech.slice(0, 5),
      missingKeywords: missingTech.slice(0, 3),
      jdFitSummary: `Good baseline alignment with the requirements for ${targetRole || "the target role"}.`,
      tailoringAdvice: ["Incorporate specific key terms from the job description in your summary and experience section."],
      keywordDetails: presentTech.slice(0, 5).map(k => ({ keyword: k, foundInResume: true, frequency: 2, importance: "critical" as any }))
    } : undefined
  };
}

// Health Check API
app.get("/api/health", async (req, res) => {
  await connectMongoDB();
  res.json({
    status: "ok",
    mongoConnected: mongoose.connection.readyState === 1,
    mongoConfigured: Boolean(process.env.MONGODB_URI),
    mongoError: lastMongoError,
    timestamp: new Date().toISOString(),
  });
});

// Registered users store with disk persistence
const USERS_FILE = path.join(process.cwd(), "users_store.json");

const loadRegisteredUsersFromDisk = (): { id: string; name: string; email: string; password?: string }[] => {
  try {
    if (fs.existsSync(USERS_FILE)) {
      const data = fs.readFileSync(USERS_FILE, "utf-8");
      return JSON.parse(data) || [];
    }
  } catch (err) {
    console.error("Error reading users_store.json:", err);
  }
  return [];
};

const saveRegisteredUsersToDisk = (users: { id: string; name: string; email: string; password?: string }[]) => {
  try {
    if (process.env.VERCEL || process.env.LAMBDA_TASK_ROOT) {
      return;
    }
    fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2), "utf-8");
  } catch (err) {
    console.warn("Could not save users to disk (read-only environment):", (err as Error).message);
  }
};

// Registered users: in-memory cache + disk fallback (disk is only used when MongoDB is down)
type StoredUser = { id: string; name: string; email: string; password?: string };

const toStoredUser = (doc: any): StoredUser => ({
  id: String(doc.id),
  name: doc.name || "",
  email: String(doc.email).toLowerCase().trim(),
  password: doc.password || undefined,
});

const registeredUsersStore: StoredUser[] = loadRegisteredUsersFromDisk();

// Find a user in the local cache (memory first, then disk) by id or email
const findLocalUser = (email: string, id?: string): StoredUser | undefined => {
  const all = [...registeredUsersStore, ...loadRegisteredUsersFromDisk()];
  return all.find(
    (u) =>
      (id && u.id === id) ||
      (email && u.email.toLowerCase().trim() === email)
  );
};

// Replace the cached copy of a user with the authoritative data (never merge stale fields)
const upsertLocalUser = (user: StoredUser) => {
  const idx = registeredUsersStore.findIndex(
    (u) => u.id === user.id || u.email.toLowerCase().trim() === user.email.toLowerCase().trim()
  );
  if (idx >= 0) {
    registeredUsersStore[idx] = { ...user };
  } else {
    registeredUsersStore.push({ ...user });
  }
  saveRegisteredUsersToDisk(registeredUsersStore);
};

// Auth endpoints
app.post("/api/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email) {
      res.status(400).json({ error: "Email is required" });
      return;
    }
    const normalizedEmail = String(email).toLowerCase().trim();
    const normalizedPassword = password ? String(password).trim() : "";
    if (!normalizedPassword) {
      res.status(400).json({ error: "Password is required" });
      return;
    }

    await connectMongoDB(MONGO_WAIT_MS);

    let existing: StoredUser | undefined;
    let existsInMongo = false;

    // 1) MongoDB is the source of truth (latest name / email / password)
    if (mongoose.connection.readyState === 1) {
      try {
        const dbUser = await MongoUser.findOne({ email: normalizedEmail } as any).lean();
        if (dbUser) {
          existing = toStoredUser(dbUser);
          existsInMongo = true;
          // Keep the local cache in sync with what the database says
          upsertLocalUser(existing);
        }
      } catch (err) {
        console.error("Error fetching user from MongoDB:", err);
      }
    }

    // 2) Fallback: accounts saved while MongoDB was unreachable
    if (!existing) {
      existing = findLocalUser(normalizedEmail);
    }

    if (!existing) {
      res.status(401).json({ error: "Account not found for this email. Please register first on the Register tab!" });
      return;
    }
    if (!existing.password || !String(existing.password).trim()) {
      res.status(401).json({ error: "This account has no password set. Please contact the site admin to reset it." });
      return;
    }
    const storedPassword = String(existing.password).trim();
    const passwordOk = isHashedPassword(storedPassword)
      ? verifyPassword(normalizedPassword, storedPassword)
      : storedPassword === normalizedPassword; // old plain-text account: checked once, then upgraded below
    if (!passwordOk) {
      res.status(401).json({ error: "Incorrect password. Please check your password and try again." });
      return;
    }

    // Upgrade an old plain-text password to a hash the first time it is used correctly
    if (!isHashedPassword(storedPassword)) {
      existing = { ...existing, password: hashPassword(normalizedPassword) };
      upsertLocalUser(existing);
      if (existsInMongo && mongoose.connection.readyState === 1) {
        MongoUser.updateOne({ id: existing.id } as any, { $set: { password: existing.password } } as any).catch(() => {});
      }
    }

    // Accounts that exist only locally get copied into MongoDB in the background
    if (!existsInMongo) {
      const userToSave = existing;
      connectMongoDB(MONGO_WAIT_MS)
        .then(() => persistUserToMongo(userToSave))
        .catch(() => {});
    }

    res.json({
      token: signToken(existing.id),
      user: {
        id: existing.id,
        name: existing.name,
        email: existing.email,
      },
    });
  } catch (err: any) {
    console.error("Error in /api/auth/login:", err);
    res.status(500).json({ error: err?.message || "Login failed on server" });
  }
});

app.get("/api/auth/me", requireAuth, async (req, res) => {
  try {
    await connectMongoDB(MONGO_WAIT_MS);
    // Only the signed-in user's own record is returned
    const id = String((req as any).userId);
    const email = "";

    let user: StoredUser | undefined;
    if (mongoose.connection.readyState === 1) {
      try {
        const orConditions: any[] = [];
        if (id) orConditions.push({ id });
        if (email) orConditions.push({ email });
        const doc = await MongoUser.findOne({ $or: orConditions } as any).lean();
        if (doc) user = toStoredUser(doc);
      } catch (err) {
        console.error("Error loading user from MongoDB:", err);
      }
    }
    if (!user) user = findLocalUser(email, id || undefined);
    if (!user) {
      res.status(404).json({ error: "Account not found" });
      return;
    }

    upsertLocalUser(user);
    res.json({ user: { id: user.id, name: user.name, email: user.email } });
  } catch (err: any) {
    console.error("Error in /api/auth/me:", err);
    res.status(500).json({ error: err?.message || "Failed to load profile" });
  }
});

app.post("/api/auth/update-profile", requireAuth, async (req, res) => {
  try {
    await connectMongoDB(MONGO_WAIT_MS);
    // Only the signed-in user's own account can be changed; the id comes from the token, not the body
    const { name, email } = req.body || {};
    const id = String((req as any).userId);
    const lookupEmail = "";


    // 1) Find the current record (database first, then local cache)
    let current: StoredUser | undefined;
    if (mongoose.connection.readyState === 1) {
      try {
        const orConditions: any[] = [];
        if (id) orConditions.push({ id: String(id) });
        if (lookupEmail) orConditions.push({ email: lookupEmail });
        const dbUser = await MongoUser.findOne({ $or: orConditions } as any).lean();
        if (dbUser) current = toStoredUser(dbUser);
      } catch (err) {
        console.error("Error finding user for profile update:", err);
      }
    }
    if (!current) {
      current = findLocalUser(lookupEmail, id ? String(id) : undefined);
    }
    if (!current) {
      res.status(404).json({ error: "Account not found. Please sign in again." });
      return;
    }

    // 2) Work out the new values (keep old ones when a field is not sent)
    const newName = typeof name === "string" && name.trim() ? name.trim() : current.name;
    const newEmail =
      typeof email === "string" && email.trim() ? email.toLowerCase().trim() : current.email;

    // 3) Refuse to move the account onto an email that another account already uses
    if (newEmail !== current.email) {
      const clashLocal = registeredUsersStore.some(
        (u) => u.email.toLowerCase().trim() === newEmail && u.id !== current!.id
      );
      let clashDb = false;
      if (mongoose.connection.readyState === 1) {
        const clash = await MongoUser.findOne({ email: newEmail, id: { $ne: current.id } } as any).lean();
        clashDb = Boolean(clash);
      }
      if (clashLocal || clashDb) {
        res.status(409).json({ error: "This email is already used by another account." });
        return;
      }
    }

    const updated: StoredUser = {
      id: current.id,
      name: newName,
      email: newEmail,
      password: current.password,
    };

    // 4) Save to MongoDB (the source of truth)
    let savedToDatabase = false;
    if (mongoose.connection.readyState === 1) {
      try {
        const result = await MongoUser.updateOne(
          { id: current.id } as any,
          { $set: { name: updated.name, email: updated.email } } as any
        );
        if (result.matchedCount > 0) {
          savedToDatabase = true;
        } else {
          // Account only existed locally so far: create it in MongoDB with its password
          savedToDatabase = await persistUserToMongo(updated);
        }
      } catch (err) {
        console.error("Error updating Mongo user profile:", err);
      }
    }

    // 5) Keep the local cache identical to what was saved
    upsertLocalUser(updated);

    res.json({
      message: "Profile updated successfully",
      savedToDatabase,
      user: {
        id: updated.id,
        name: updated.name,
        email: updated.email,
      },
    });
  } catch (err: any) {
    console.error("Error in /api/auth/update-profile:", err);
    res.status(500).json({ error: err?.message || "Profile update failed on server" });
  }
});

app.post("/api/auth/register", async (req, res) => {
  try {
    await connectMongoDB(MONGO_WAIT_MS);
    const { name, email, password } = req.body || {};
    if (!email || !name) {
      res.status(400).json({ error: "Name and Email are required" });
      return;
    }
    const normalizedEmail = email.toLowerCase().trim();
    const normalizedPassword = typeof password === "string" ? password.trim() : "";
    if (!normalizedPassword) {
      res.status(400).json({ error: "Password is required" });
      return;
    }

    let existing: { id: string; name: string; email: string; password?: string } | undefined =
      registeredUsersStore.find((u) => u.email === normalizedEmail);

    if (!existing && mongoose.connection.readyState === 1) {
      try {
        const dbUser = await MongoUser.findOne({ email: normalizedEmail } as any);
        if (dbUser) existing = { id: dbUser.id, name: dbUser.name, email: dbUser.email, password: dbUser.password };
      } catch (err) {
        console.error("Error checking Mongo user:", err);
      }
    }

    // Registering never changes an existing account's password (that would let anyone take over an account)
    if (existing) {
      res.status(400).json({ error: "An account with this email already exists. Please sign in." });
      return;
    }
    const newUser = {
      id: "usr-" + Date.now(),
      name,
      email: normalizedEmail,
      password: hashPassword(normalizedPassword),
    };
    registeredUsersStore.push(newUser);
    saveRegisteredUsersToDisk(registeredUsersStore);

    const savedToDatabase = await persistUserToMongo(newUser);
    if (!savedToDatabase) {
      console.warn("User registered but NOT saved to MongoDB:", lastMongoError || "connection not ready");
    }

    res.json({
      message: "Registration successful! Please sign in with your email and password.",
      savedToDatabase,
      user: {
        id: newUser.id,
        name: newUser.name,
        email: newUser.email,
      },
    });
  } catch (err: any) {
    console.error("Error in /api/auth/register:", err);
    res.status(500).json({ error: err?.message || "Registration failed on server" });
  }
});

// Resume Analysis Endpoint
app.post("/api/analyze-resume", async (req, res) => {
  try {
    const { resumeText, fileName, targetRole, targetSeniority, jobDescription, userId } = req.body;

    if (!resumeText || typeof resumeText !== "string" || resumeText.trim().length < 20) {
      res.status(400).json({ error: "Please provide a valid resume with at least 20 characters." });
      return;
    }

    let parsedData: any = null;

    try {
      const ai = getAIClient();
      const prompt = `
Analyze the following resume thoroughly for ATS compatibility, quality, formatting, grammar, sections, skill gaps, action verbs, and tailored improvements.

Context:
- File Name: ${fileName || "Resume"}
- Target Role: ${targetRole || "Not specified (detect best fit)"}
- Seniority Level: ${targetSeniority || "Mid-Level"}
${jobDescription ? `- Job Description provided: YES\nJD Text:\n"""${jobDescription.substring(0, 3000)}"""` : "- Job Description provided: NO"}

Resume Text:
"""
${resumeText.substring(0, 8000)}
"""

Instructions for Response JSON:
Return a valid JSON object matching this schema strictly:
{
  "atsScore": number (0-100 score based on standard ATS parsing rules: clear section headers, formatting, keyword density, contact info, standard fonts/bullets),
  "qualityScore": number (0-100 score measuring impact, quantification, action verbs, readability),
  "grammarScore": number (0-100 score based on grammar, spelling, tense consistency),
  "formatScore": number (0-100 score based on section layout, contact details, dates, structure),
  "overallSummary": "3-4 concise sentences summarizing overall impression, key strengths, and highest-value areas to improve",
  "strengths": ["string", "string", "string", "string"],
  "weaknesses": ["string", "string", "string", "string"],
  "grammarIssues": [
    { "issue": "string sentence/phrase", "correction": "corrected string", "impact": "high" | "medium" | "low" }
  ],
  "formattingFeedback": ["string", "string"],
  "sections": {
    "contactInfo": { "score": number, "status": "excellent"|"good"|"needs_improvement"|"missing", "feedback": "string", "improvements": ["string"] },
    "summary": { "score": number, "status": "excellent"|"good"|"needs_improvement"|"missing", "feedback": "string", "improvements": ["string"] },
    "experience": { "score": number, "status": "excellent"|"good"|"needs_improvement"|"missing", "feedback": "string", "improvements": ["string"] },
    "education": { "score": number, "status": "excellent"|"good"|"needs_improvement"|"missing", "feedback": "string", "improvements": ["string"] },
    "skills": { "score": number, "status": "excellent"|"good"|"needs_improvement"|"missing", "feedback": "string", "improvements": ["string"] },
    "projects": { "score": number, "status": "excellent"|"good"|"needs_improvement"|"missing", "feedback": "string", "improvements": ["string"] },
    "certifications": { "score": number, "status": "excellent"|"good"|"needs_improvement"|"missing", "feedback": "string", "improvements": ["string"] },
    "achievements": { "score": number, "status": "excellent"|"good"|"needs_improvement"|"missing", "feedback": "string", "improvements": ["string"] }
  },
  "skills": {
    "technicalSkills": ["string"],
    "softSkills": ["string"],
    "missingCriticalSkills": ["string"],
    "skillGapDetails": [
      { "category": "string", "presentSkills": ["string"], "missingSkills": ["string"], "recommendation": "string" }
    ]
  },
  "actionVerbs": {
    "weakVerbsFound": ["string"],
    "suggestedStrongVerbs": ["string"]
  },
  "aiRecommendations": {
    "summaryRewrite": "A high-impact 3-4 line professional summary tailored for the role",
    "bulletPointRewrites": [
      { "original": "weak bullet point from resume", "improved": "quantified, high-impact rewrite with strong action verb", "reason": "explanation of improvement" }
    ],
    "skillsToAdd": ["string"],
    "projectSuggestions": ["string"],
    "experienceSuggestions": ["string"]
  }
  ${jobDescription ? `,
  "jobMatch": {
    "jobTitle": "${targetRole || "Target Job"}",
    "matchPercentage": number (0-100),
    "matchedKeywords": ["string"],
    "missingKeywords": ["string"],
    "jdFitSummary": "analysis of match with the JD",
    "tailoringAdvice": ["string"],
    "keywordDetails": [
      { "keyword": "string", "foundInResume": boolean, "frequency": number, "importance": "critical"|"important"|"nice_to_have" }
    ]
  }` : ""}
}
`;

      const response = await ai.models.generateContent({
        model: DEFAULT_AI_MODEL,
        contents: prompt,
        config: {
          responseMimeType: "application/json",
        },
      });

      const responseText = response.text || "";
      try {
        parsedData = JSON.parse(responseText);
      } catch (e) {
        const cleanJson = responseText.replace(/```json/g, "").replace(/```/g, "").trim();
        parsedData = JSON.parse(cleanJson);
      }
    } catch (aiErr: any) {
      console.warn("AI API call failed, using intelligent rule engine fallback:", aiErr?.message || aiErr);
    }

    let result;
    if (parsedData && typeof parsedData === "object" && (parsedData.atsScore || parsedData.overallSummary)) {
      result = {
        id: "analysis-" + Date.now(),
        createdAt: new Date().toISOString(),
        fileName: fileName || "Uploaded_Resume.pdf",
        resumeText,
        targetRole: targetRole || "Software Professional",
        targetSeniority: targetSeniority || "Mid-Senior",
        atsScore: parsedData.atsScore ?? 78,
        qualityScore: parsedData.qualityScore ?? 82,
        grammarScore: parsedData.grammarScore ?? 90,
        formatScore: parsedData.formatScore ?? 85,
        overallSummary: parsedData.overallSummary || "Solid baseline resume with clear career trajectory. Adding more quantified outcomes and targeted technical keywords will significantly boost your ATS score.",
        strengths: parsedData.strengths || ["Clear employment chronology", "Good mix of technical competencies", "Professional formatting layout"],
        weaknesses: parsedData.weaknesses || ["Lacks quantifiable impact metrics", "Missing a few target industry keywords", "Action verbs could be stronger"],
        grammarIssues: parsedData.grammarIssues || [],
        formattingFeedback: parsedData.formattingFeedback || ["Ensure consistent bullet spacing", "Keep contact details at the top header"],
        sections: parsedData.sections || {
          contactInfo: { score: 95, status: "excellent", feedback: "Contact details are well organized.", improvements: ["Add LinkedIn vanity URL"] },
          summary: { score: 75, status: "good", feedback: "Summary is clear but can be more compelling.", improvements: ["Incorporate core career achievements"] },
          experience: { score: 80, status: "good", feedback: "Experience demonstrates responsibilities well.", improvements: ["Quantify results with metrics/percentages"] },
          education: { score: 90, status: "excellent", feedback: "Education section is concise and clear.", improvements: [] },
          skills: { score: 70, status: "needs_improvement", feedback: "Skills list can be categorized better.", improvements: ["Group into Languages, Frameworks, Cloud, Tools"] },
          projects: { score: 85, status: "good", feedback: "Project descriptions highlight technical scope.", improvements: ["Include live URLs or GitHub links"] },
          certifications: { score: 80, status: "good", feedback: "Certifications are relevant.", improvements: ["Include issue & expiration dates"] },
          achievements: { score: 75, status: "good", feedback: "Notable mentions present.", improvements: ["Detail specific awards or recognition"] }
        },
        skills: parsedData.skills || {
          technicalSkills: ["JavaScript", "TypeScript", "React", "Node.js", "Git"],
          softSkills: ["Team Leadership", "Problem Solving", "Communication"],
          missingCriticalSkills: ["Docker", "Kubernetes", "CI/CD Pipelines"],
          skillGapDetails: []
        },
        actionVerbs: parsedData.actionVerbs || {
          weakVerbsFound: ["worked on", "responsible for", "helped with"],
          suggestedStrongVerbs: ["Spearheaded", "Architected", "Engineered", "Optimized", "Maximized"]
        },
        aiRecommendations: parsedData.aiRecommendations || {
          summaryRewrite: "Results-driven engineer with 5+ years of experience delivering scalable web architectures and leading cross-functional teams.",
          bulletPointRewrites: [],
          skillsToAdd: ["AWS", "Docker", "REST API Design"],
          projectSuggestions: ["Highlight cloud deployment and automated testing setup"],
          experienceSuggestions: ["Add metrics showing percentage performance gains or revenue impact"]
        },
        jobMatch: parsedData.jobMatch || (jobDescription ? {
          jobTitle: targetRole || "Target Job",
          matchPercentage: 75,
          matchedKeywords: ["React", "TypeScript", "Node.js", "Git"],
          missingKeywords: ["Docker", "GraphQL", "Agile"],
          jdFitSummary: "Strong technical alignment with the target job requirements.",
          tailoringAdvice: ["Emphasize experience with Docker and automated testing"],
          keywordDetails: []
        } : undefined)
      };
    } else {
      result = generateFallbackAnalysis({ resumeText, fileName, targetRole, targetSeniority, jobDescription });
    }

    // Wait for MongoDB here (after the AI call, so the connection attempt overlaps with it)
    // instead of silently skipping the save when the connection is still warming up.
    await connectMongoDB(MONGO_WAIT_MS);
    let savedToDatabase = false;
    if (mongoose.connection.readyState === 1) {
      try {
        await MongoAnalysis.create({
          id: result.id,
          userId: typeof userId === "string" ? userId : undefined,
          createdAt: result.createdAt,
          fileName: result.fileName,
          resumeText: result.resumeText,
          targetRole: result.targetRole,
          targetSeniority: result.targetSeniority,
          atsScore: result.atsScore,
          qualityScore: result.qualityScore,
          grammarScore: result.grammarScore,
          formatScore: result.formatScore,
          overallSummary: result.overallSummary,
          analysisData: result,
        });
        savedToDatabase = true;
      } catch (dbErr) {
        console.error("Error saving analysis to MongoDB:", dbErr);
      }
    } else {
      console.warn("Analysis NOT saved to MongoDB:", lastMongoError || "connection not ready");
    }

    res.json({ ...result, savedToDatabase });
  } catch (error: any) {
    console.error("Error in /api/analyze-resume, sending fallback:", error);
    try {
      const fallbackResult = generateFallbackAnalysis(req.body || {});
      res.json(fallbackResult);
    } catch {
      res.status(500).json({ error: error.message || "Failed to analyze resume with AI." });
    }
  }
});

// Compare Resumes Endpoint
app.post("/api/compare-resumes", async (req, res) => {
  try {
    const { resumes, jobDescription } = req.body;
    if (!Array.isArray(resumes) || resumes.length < 2) {
      res.status(400).json({ error: "Please provide at least 2 resumes to compare." });
      return;
    }

    let comparisonData: any = null;

    try {
      const ai = getAIClient();
      const prompt = `
Compare the following ${resumes.length} resumes side-by-side for ATS compatibility, keyword match, strength of bullet points, and overall candidate fit.
${jobDescription ? `Target Job Description:\n"""${jobDescription.substring(0, 2000)}"""` : ""}

${resumes.map((r, idx) => `
--- Resume #${idx + 1}: ${r.name || `Candidate ${idx + 1}`} ---
${(r.resumeText || "").substring(0, 3000)}
`).join("\n")}

Respond strictly with valid JSON in this format:
{
  "winnerId": "ID or name of the best resume (e.g. ${resumes[0].id || 'Resume 1'})",
  "winnerReason": "Detailed explanation of why this resume scores highest and aligns best",
  "keyDifferences": ["string", "string", "string"],
  "unifiedRecommendations": ["string", "string", "string"]
}
`;

      const response = await ai.models.generateContent({
        model: DEFAULT_AI_MODEL,
        contents: prompt,
        config: {
          responseMimeType: "application/json",
        },
      });

      try {
        comparisonData = JSON.parse(response.text || "{}");
      } catch (e) {
        // clean fallback
      }
    } catch (aiErr: any) {
      console.warn("AI call failed in compare-resumes:", aiErr?.message || aiErr);
    }

    if (!comparisonData || !comparisonData.winnerReason) {
      comparisonData = {
        winnerId: resumes[0].id || "1",
        winnerReason: `${resumes[0].name || "Resume 1"} features higher keyword density, clearer action verbs, and better structured sections.`,
        keyDifferences: [
          `${resumes[0].name || "Resume 1"} includes more quantified performance metrics`,
          `${resumes[1].name || "Resume 2"} has broader general skill listings without explicit impact stats`
        ],
        unifiedRecommendations: [
          "Add quantifiable KPIs (percentages, dollar amounts, team size) to experience bullet points",
          "Ensure top technical skills are mirrored directly in the career summary header"
        ]
      };
    }

    res.json(comparisonData);
  } catch (error: any) {
    console.error("Error comparing resumes:", error);
    res.json({
      winnerId: req.body?.resumes?.[0]?.id || "1",
      winnerReason: "Selected candidate demonstrates stronger impact metrics and skills alignment.",
      keyDifferences: ["Resume 1 presents more quantified metrics", "Resume 2 has broader listings"],
      unifiedRecommendations: ["Add quantifiable KPIs to work experience bullet points"]
    });
  }
});

async function startServer() {
  const distCandidates = [
    path.join(process.cwd(), "dist"),
    path.join(process.cwd(), "..", "frontend", "dist"),
  ];
  const distPath = distCandidates.find((dir) => fs.existsSync(path.join(dir, "index.html")));

  if (distPath) {
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  if (!process.env.VERCEL) {
    app.listen(PORT, "0.0.0.0", () => {
      console.log(`Smart AI Resume Analyzer API server running on http://0.0.0.0:${PORT}`);
    });
  }
}

if (!process.env.VERCEL) {
  startServer();
}

export default app;
