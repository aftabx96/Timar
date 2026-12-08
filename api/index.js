// Vercel runs this file as one serverless function for every /api and /uploads request
// (see vercel.json). The tables are created at build time by `npm run migrate`, so nothing
// is set up here. The website itself is served by Vercel from frontend/dist.
import { createApp } from '../backend/src/app.js'

export default createApp()
