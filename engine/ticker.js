// A worker's timer keeps running at full speed when the Meet tab is in the background.
let id = 0;
onmessage = (e) => { clearInterval(id); if (e.data) id = setInterval(() => postMessage(0), 1000 / 30); };
