const admin = require('firebase-admin');

let tokens = {};
let appInstance = null;

function getApp() {
  if (!appInstance) {
    const credentialsBase64 = process.env.FCM_CREDENTIALS;
    const credentialsJson = Buffer.from(credentialsBase64, 'base64').toString('utf8');
    const serviceAccount = JSON.parse(credentialsJson);
    appInstance = admin.initializeApp({
      credential: admin.credential.cert(serviceAccount),
      projectId: process.env.FCM_PROJECT_ID,
    });
  }
  return appInstance;
}

function getRandomCard() {
  const cards = [
    '今天要开心哦，欣欣宝贝',
    '我在想你，老婆💭',
    '为什么不来找我呀🥺',
    '想你了~💗',
    '快快来找我！',
    '今天有没有想我呀',
    '好想见到你',
  ];
  return cards[Math.floor(Math.random() * cards.length)];
}

exports.main_handler = async (event) => {
  const path = event.path || '';
  const method = event.httpMethod || 'GET';

  // 注册 Token
  if (path === '/api/register-token' && method === 'POST') {
    const body = JSON.parse(event.body || '{}');
    const token = body.token;
    if (token) {
      tokens[token] = { token };
      return { statusCode: 200, body: JSON.stringify({ success: true }) };
    }
    return { statusCode: 400, body: JSON.stringify({ error: 'Missing token' }) };
  }

  // 发送推送
  if (path === '/api/send-push') {
    const tokenList = Object.keys(tokens);
    if (tokenList.length === 0) {
      return { statusCode: 200, body: JSON.stringify({ success: true }) };
    }

    const isVideoCall = event.queryString?.video === 'true';
    const pushType = isVideoCall ? 'video_call' : 'auto_push';
    const notificationBody = isVideoCall ? '对方邀请你进行视频通话' : getRandomCard();

    const app = getApp();
    for (const token of tokenList) {
      try {
        await app.messaging().send({
          token: token,
          data: { body: notificationBody, type: pushType },
          android: { priority: 'high' },
        });
      } catch (error) {
        if (error.code === 'messaging/invalid-registration-token') {
          delete tokens[token];
        }
      }
    }

    return { statusCode: 200, body: JSON.stringify({ success: true }) };
  }

  return { statusCode: 404, body: JSON.stringify({ error: 'Not found' }) };
};

// 本地服务器适配（用于 Render）
if (require.main === module) {
  const http = require('http');
  const url = require('url');

  const server = http.createServer(async (req, res) => {
    const parsedUrl = url.parse(req.url || '/', true);
    const path = parsedUrl.pathname || '/';
    const method = req.method || 'GET';

    let body = '';
    await new Promise((resolve) => {
      req.on('data', chunk => { body += chunk; });
      req.on('end', resolve);
    });

    const event = {
      path: path,
      httpMethod: method,
      queryString: parsedUrl.query,
      body: body || undefined,
    };

    const result = await exports.main_handler(event);
    res.writeHead(result.statusCode, { 'Content-Type': 'application/json' });
    res.end(result.body);
  });

  const PORT = process.env.PORT || 3000;
  server.listen(PORT);
}