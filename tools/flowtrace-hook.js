const net = require('net');

const host = process.env.FLOWTRACE_HOST || '127.0.0.1';
const port = Number(process.env.FLOWTRACE_PORT || 3847);
const enabled = process.env.FLOWTRACE_ENABLED === '1';

let socket = null;
let connected = false;
let queue = [];

const connect = () => {
  if (!enabled || connected) return;
  socket = net.createConnection({ host, port }, () => {
    connected = true;
    flush();
  });
  socket.on('error', () => {
    connected = false;
  });
};

const flush = () => {
  if (!socket || !connected) return;
  for (const line of queue) {
    socket.write(line);
  }
  queue = [];
};

const send = (event) => {
  const line = JSON.stringify(event) + '\n';
  if (connected && socket) {
    socket.write(line);
  } else {
    queue.push(line);
  }
};

const wrap = (name, fn) => {
  return function (...args) {
    send({ type: 'enter', name, input: args });
    try {
      const result = fn.apply(this, args);
      if (result && typeof result.then === 'function') {
        return result.then((value) => {
          send({ type: 'exit', name, output: value });
          return value;
        }).catch((err) => {
          send({ type: 'exit', name, output: { error: String(err) } });
          throw err;
        });
      }
      send({ type: 'exit', name, output: result });
      return result;
    } catch (err) {
      send({ type: 'exit', name, output: { error: String(err) } });
      throw err;
    }
  };
};

global.flowtrace = { wrap, send };

process.on('exit', () => {
  send({ type: 'exit', name: 'process', output: { code: process.exitCode ?? 0 } });
});

connect();
