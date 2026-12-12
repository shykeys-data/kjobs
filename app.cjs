// Startup file for LiteSpeed's Node.js runner, which loads apps with require().
// The server is an ES module, so hand over with a dynamic import.
import('./apps/server/dist/main.js').catch((err) => {
  console.error(err);
  process.exit(1);
});
