import express from "express";
import cors from "cors";
import { toNodeHandler } from "better-auth/node";
import { auth } from "./lib/auth.js";


import serviceRoutes from "./routes/service.routes.js";
import appointmentRoutes from "./routes/appointment.routes.js";
import paymentRoutes from "./routes/payment.routes.js";
import userRoutes from "./routes/user.routes.js";
import adminRoutes from "./routes/admin.routes.js";
import uploadRoutes from "./routes/upload.routes.js";
import { handleStripeWebhook } from "./controllers/payment.controller.js";
import { getAllowedOrigins } from "./lib/origins.js";

import connectDB from "./config/db.js";
import { connectAuthDB } from "./lib/auth.js"; 

const app = express();

app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Welcome to SalonBook API!",
    health: "/api/health",
  });
});

const allowedOrigins = getAllowedOrigins();

// CORS configuration
app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
  })
);

// Connect databases before handling API requests
app.use(async (req, res, next) => {
  try {
    await Promise.all([
      connectDB(),
      connectAuthDB(),
    ]);

    next();
  } catch (error) {
    next(error);
  }
});

// A blocked user must not keep using Better Auth session endpoints even if an
// old session cookie is still present. Sign-out stays available so the client
// can clear the cookie cleanly.
app.use("/api/auth", async (req, res, next) => {
  if (req.path === "/sign-out") return next();

  try {
    const session = await auth.api.getSession({ headers: req.headers });

    if (session?.user?.isBlocked) {
      return res.status(403).json({
        success: false,
        code: "USER_BLOCKED",
        message: "Your account has been blocked. Please contact support.",
      });
    }
  } catch {
    // Invalid cookies are handled by Better Auth itself.
  }

  next();
});

// Better Auth route
app.all("/api/auth/*splat", toNodeHandler(auth));

// Stripe webhook must receive the raw body before express.json()
app.post(
  "/api/payments/webhook",
  express.raw({ type: "application/json" }),
  handleStripeWebhook
);

// Parse JSON requests for the other routes
app.use(express.json({ limit: "8mb" }));

app.use("/api/services", serviceRoutes);
app.use("/api/appointments", appointmentRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/users", userRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/uploads", uploadRoutes);

// Health check
app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "SalonBook API is running!",
  });
});

// Unknown API route
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found.",
  });
});

// Global error handler
app.use((error, req, res, next) => {
  console.error("Unhandled server error:", error);

  if (res.headersSent) {
    return next(error);
  }

  res.status(error.status || 500).json({
    success: false,
    message:
      process.env.NODE_ENV === "production"
        ? "Internal server error."
        : error.message || "Internal server error.",
  });
});

export default app;
