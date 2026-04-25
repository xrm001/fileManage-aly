require('dotenv').config();
const express = require('express');
const mysql = require('mysql2/promise');
const bcrypt = require('bcrypt');
const path = require('path');

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// 根路径返回登录页
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'login.html'));
});

// 主页面
app.get('/main.html', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'main.html'));
});

// 数据库连接池
const pool = mysql.createPool({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_DATABASE,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
});

// 登录 API
app.post('/api/login', async (req, res) => {
    const { username, password } = req.body;

    if (!username || !password) {
        return res.json({ success: false, message: '用户名或密码不匹配，请重新输入！' });
    }

    try {
        const [rows] = await pool.execute(
            'SELECT * FROM person WHERE username = ?',
            [username]
        );

        if (rows.length === 0) {
            return res.json({ success: false, message: '用户名或密码不匹配，请重新输入！' });
        }

        const user = rows[0];
        const match = password === user.password;

        if (match) {
            res.json({ success: true, message: '登录成功' });
        } else {
            res.json({ success: false, message: '用户名或密码不匹配，请重新输入！' });
        }
    } catch (error) {
        console.error('登录错误:', error);
        res.json({ success: false, message: '用户名或密码不匹配，请重新输入！' });
    }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`服务器已启动，访问地址: http://localhost:${PORT}`);
});
