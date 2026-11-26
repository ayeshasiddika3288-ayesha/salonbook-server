
import "dotenv/config";

// Server-only Better Auth handler. The browser uses its own auth helper
// through the Next.js rewrite; nothing from the client repo is imported here.

import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { MongoClient, ObjectId } from "mongodb";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { jwt } from "better-auth/plugins";
import { getAllowedOrigins, getAuthBaseURL } from "./origins.js";

if (!process.env.MONGODB_URI) {
  throw new Error("MONGODB_URI is missing.");
}

const cached = globalThis.betterAuthMongo || {
  client: new MongoClient(process.env.MONGODB_URI),
  promise: null,
};

globalThis.betterAuthMongo = cached;

const mongoClient = cached.client;
const authDatabase = mongoClient.db("salonbook");

export const connectAuthDB = async () => {
  if (!cached.promise) {
    cached.promise = mongoClient.connect().catch((error) => {
      cached.promise = null;
      throw error;
    });
  }

  await cached.promise;
  console.log("Better Auth MongoDB connected successfully!");
};

const trustedOrigins = getAllowedOrigins();
const authBaseURL = getAuthBaseURL();

const isProduction = process.env.NODE_ENV === "production";

const socialProviders = {};

if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
  socialProviders.google = {
    clientId: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
  };
}

export const auth = betterAuth({
  database: mongodbAdapter(authDatabase, {
    client: mongoClient,
  }),

  baseURL: authBaseURL || undefined,

  trustedOrigins,

  // Auth requests are proxied through the client domain, so the session cookie
  // is first-party and can stay SameSite=Lax (Secure on HTTPS deployments).
  advanced: {
    useSecureCookies: isProduction,
    defaultCookieAttributes: {
      sameSite: "lax",
      secure: isProduction,
      httpOnly: true,
    },
  },

  emailAndPassword: {
    enabled: true,
    minPasswordLength: 6,
  },

  socialProviders,

  user: {
    additionalFields: {
      role: {
        type: "string",
        required: false,
        defaultValue: "customer",
        input: false,
      },
      isBlocked: {
        type: "boolean",
        required: false,
        defaultValue: false,
        input: false,
      },
      phone: {
        type: "string",
        required: false,
        defaultValue: "",
        input: true,
      },
    },
  },

  // This runs for every session source (email/password and Google), so a
  // blocked user can never receive a Better Auth session at all.
  databaseHooks: {
    session: {
      create: {
        before: async (session, ctx) => {
          const internalAdapter = ctx?.context?.internalAdapter;

          const user = internalAdapter?.findUserById
            ? await internalAdapter.findUserById(session.userId)
            : await authDatabase.collection("user").findOne(
                {
                  _id: ObjectId.isValid(session.userId)
                    ? new ObjectId(session.userId)
                    : session.userId,
                },
                { projection: { isBlocked: 1 } }
              );

          if (user?.isBlocked) {
            throw new APIError("FORBIDDEN", {
              message: "Your account has been blocked. Please contact support.",
              code: "USER_BLOCKED",
            });
          }
        },
      },
    },
  },

  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      const passwordPaths = [
        "/sign-up/email",
        "/change-password",
        "/reset-password",
      ];

      if (!passwordPaths.includes(ctx.path)) {
        return;
      }

      const body = ctx.body || {};
      const password = body.password ?? body.newPassword;

      if (typeof password !== "string") {
        return;
      }

      if (password.length < 6) {
        throw new APIError("BAD_REQUEST", {
          message: "Password must be at least 6 characters long.",
        });
      }

      if (!/[A-Z]/.test(password) || !/[a-z]/.test(password)) {
        throw new APIError("BAD_REQUEST", {
          message:
            "Password must include at least one uppercase and one lowercase letter.",
        });
      }
    }),
  },

  plugins: [
    jwt({
      jwt: {
        definePayload: ({ user }) => ({
          id: user.id,
          email: user.email,
          role: user.role,
          isBlocked: user.isBlocked,
        }),
      },
    }),
  ],
});
