// Mirrors system/examples/sillytavern/start.js (async kernel + kernel.port() + daemon).
// URL capture follows the Critical Pattern Lock: capture-group regex, then
// local.set url from input.event[1].
module.exports = async (kernel) => {
  const availablePort = await kernel.port()
  return {
    daemon: true,
    run: [
      {
        method: "shell.run",
        params: {
          env: {
            PORT: availablePort,
          },
          path: "app",
          message: [
            "node server.js"
          ],
          on: [{
            // The regular expression pattern to monitor.
            // When this pattern occurs in the shell terminal, the shell will return,
            // and the script will go onto the next step.
            "event": "/(http:\\/\\/[0-9.:]+)/",

            // "done": true will move to the next step while keeping the shell alive.
            "done": true
          }]
        }
      },
      {
        // This step sets the local variable 'url'.
        // This local variable will be used in pinokio.js to display the "Open WebUI" tab when the value is set.
        method: "local.set",
        params: {
          // the input.event is the regular expression match object from the previous step.
          // input.event[1] is the URL captured by the parenthesis in the pattern above.
          url: "{{input.event[1]}}"
        }
      },
      // Local network sharing (same step sillytavern ships commented out —
      // enabled here because this hub is meant to be shared with other devices)
      {
        method: "proxy.start",
        params: {
          uri: "{{local.url}}",
          name: "Local Sharing"
        }
      }
    ]
  }
}
