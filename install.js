// Mirrors system/examples/sillytavern/install.js (npm install step + notify step).
// No git clone step: the app ships inside this launcher's app/ folder.
module.exports = {
  run: [
    {
      method: "shell.run",
      params: {
        path: "app",
        env: {
          NODE_ENV: "production"
        },
        message: [
          "npm i --no-audit --no-fund --quiet"
        ]
      }
    },
    // Pre-fetch the news so the portal is full of content on first launch
    {
      method: "shell.run",
      params: {
        path: "app",
        message: [
          "node scripts/update-data.js"
        ]
      }
    },
    {
      method: "notify",
      params: {
        html: "Click the 'start' tab to launch your AI News Hub!"
      }
    }
  ]
}
