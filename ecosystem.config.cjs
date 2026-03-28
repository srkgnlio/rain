module.exports = {
  apps: [{
    name: 'rain-city-necropolis',
    script: 'npx',
    args: 'tsx src/server.ts',
    cwd: './server',
    env: {
      NODE_ENV: 'production',
      PORT: 3000,
    },
    instances: 1,
    autorestart: true,
    watch: false,
    max_memory_restart: '512M',
    error_file: './logs/error.log',
    out_file: './logs/out.log',
    merge_logs: true,
    time: true,
  }],
};
