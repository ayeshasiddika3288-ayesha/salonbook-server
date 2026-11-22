import express from "express";

import { uploadImage } from "../controllers/upload.controller.js";
import { verifyToken } from "../middlewares/auth.middleware.js";

const router = express.Router();

// Public upload endpoint for new user registration.
// Image type and size are validated in the controller.
router.post("/register", uploadImage);

// Authenticated upload endpoint for existing users.
router.post("/", verifyToken, uploadImage);

export default router;