const net = require('net');

const client = net.createConnection({ host: '127.0.0.1', port: 3847 }, () => {
  const events = [
    { type: 'enter', name: 'handleSubmit', input: { email: 'sal.com', password: '123456' } },
    { type: 'enter', name: 'validateFields', input: { email: 'sal.com' } },
    { type: 'enter', name: 'isEmailValid', input: 'sal.com' },
    { type: 'exit', name: 'isEmailValid', output: true },
    { type: 'exit', name: 'validateFields', output: true },
    { type: 'exit', name: 'handleSubmit', output: null }
  ];

  client.write(JSON.stringify({ type: 'reset' }) + '\n');
  client.write(JSON.stringify({ type: 'events', events }) + '\n');
  client.end();
});

client.on('error', (err) => {
  console.error('FlowTrace client error:', err.message);
});
