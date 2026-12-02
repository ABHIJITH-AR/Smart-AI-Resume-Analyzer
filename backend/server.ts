import "dotenv/config";
import express from "express";
import path from "path";
import cors from "cors";
import fs from "fs";
import { GoogleGenAI, Type } from "@google/genai";
import mongoose from "mongoose";

const app = express();
const PORT = Number(process.env.PORT) || 3000;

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
      res.status(401).json({ error: "This account has no password set. Please register again with the same email to set a password." });
      return;
    }
    if (String(existing.password).trim() !== normalizedPassword) {
      res.status(401).json({ error: "Incorrect password. Please check your password and try again." });
      return;
    }

    // Accounts that exist only locally get copied into MongoDB in the background
    if (!existsInMongo) {
      const userToSave = existing;
      connectMongoDB(MONGO_WAIT_MS)
        .then(() => persistUserToMongo(userToSave))
        .catch(() => {});
    }

    res.json({
      token: "mock-jwt-token-" + Date.now(),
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

app.post("/api/auth/update-profile", async (req, res) => {
  try {
    await connectMongoDB(MONGO_WAIT_MS);
    const { id, oldEmail, name, email } = req.body || {};

    const lookupEmail = String(oldEmail || email || "").toLowerCase().trim();
    if (!id && !lookupEmail) {
      res.status(400).json({ error: "User ID or email is required" });
      return;
    }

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
      message: "Profile updated succe
