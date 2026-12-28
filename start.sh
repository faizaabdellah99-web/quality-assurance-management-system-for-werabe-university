#!/bin/sh
# Needs Node.js 20+ and a running MongoDB.
set -e
cd "$(dirname "$0")"
node setup.mjs
(cd backend && npm install)
(cd frontend && npm install && npm run build)
(cd backend && npm run seed && echo "Open http://localhost:4000" && npm start)
