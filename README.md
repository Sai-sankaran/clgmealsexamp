<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/64217e2b-11d9-4f05-8598-7ef97312b281

## Run Locally

**Prerequisites:**  Node.js and a reachable MySQL server

1. Install dependencies:
   `npm install`
2. Create a `.env` file with your MySQL connection settings:
   `MYSQL_HOST=127.0.0.1`
   `MYSQL_PORT=3306`
   `MYSQL_USER=root`
   `MYSQL_PASSWORD=your_password`
   `MYSQL_DATABASE=excel_db_studio`
   `API_PORT=3001`
3. Start the API server:
   `npm run server`
4. Start the frontend:
   `npm run dev`
5. In the app, connect using the database name you want to use (for example `excel_db_studio`).
