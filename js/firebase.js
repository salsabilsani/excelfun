// ============================================
// FIREBASE INITIALIZATION
// ExcelFun
// ============================================

import { initializeApp } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";

import {
  getAuth
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";

import {
  getFirestore
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";

import {
  firebaseConfig
} from "./firebase-config.js";

// --------------------------------------------
// CHECK CONFIGURATION
// --------------------------------------------

export const firebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
  firebaseConfig.projectId &&
  firebaseConfig.appId
);

// --------------------------------------------
// INITIALIZE FIREBASE
// --------------------------------------------

const app = initializeApp(firebaseConfig);

// --------------------------------------------
// INITIALIZE AUTHENTICATION
// --------------------------------------------

const auth = getAuth(app);

// --------------------------------------------
// INITIALIZE FIRESTORE
// --------------------------------------------

const db = getFirestore(app);

// --------------------------------------------
// EXPORT
// --------------------------------------------

export { app, auth, db };