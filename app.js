require('dotenv').config();
const express = require('express');
const mysql = require('mysql2/promise');
const path = require('path');
const multer = require('multer');
const OSS = require('ali-oss');

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// 阿里云 OSS 客户端
const ossClient = new OSS({
    region: process.env.OSS_REGION,
    endpoint: process.env.OSS_ENDPOINT,
    accessKeyId: process.env.OSS_ACCESS_KEY_ID,
    accessKeySecret: process.env.OSS_ACCESS_KEY_SECRET,
    bucket: process.env.OSS_BUCKET
});

// multer 内存存储
const upload = multer({ storage: multer.memoryStorage() });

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

// 文件上传接口
app.post('/api/upload', upload.array('files'), async (req, res) => {
    const { fileNames, fileTypes, descriptions, username } = req.body;

    if (!username) {
        return res.json({ success: false, message: '用户未登录，请先登录' });
    }
    if (!req.files || req.files.length === 0) {
        return res.json({ success: false, message: '没有上传文件' });
    }

    try {
        // 查询用户信息
        const [users] = await pool.execute(
            'SELECT id, dept_id FROM person WHERE username = ?',
            [username]
        );
        if (users.length === 0) {
            return res.json({ success: false, message: '用户不存在' });
        }
        const user = users[0];

        const results = [];
        const names = Array.isArray(fileNames) ? fileNames : [fileNames];
        const types = Array.isArray(fileTypes) ? fileTypes : [fileTypes];
        const descs = Array.isArray(descriptions) ? descriptions : [descriptions];

        for (let i = 0; i < req.files.length; i++) {
            const file = req.files[i];
            const fileName = names[i] || file.originalname;
            const fileType = types[i] || '其他';
            const description = descs[i] || '';
            const ext = fileName.includes('.') ? fileName.split('.').pop() : '';
            const ossPath = `${username}/${fileType}/${fileName}`;

            // 上传 OSS
            const ossResult = await ossClient.put(ossPath, file.buffer);
            const ossUrl = ossResult.url || `https://${process.env.OSS_BUCKET}.${process.env.OSS_ENDPOINT}/${ossPath}`;

            // 插入数据库
            await pool.execute(
                'INSERT INTO files (filename, file_type, file_ext, description, file_size, oss_url, uploader_id, dept_id, upload_time, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW(), 1)',
                [fileName, fileType, ext, description, file.size, ossUrl, user.id, user.dept_id]
            );

            results.push({ filename: fileName, ossUrl, size: file.size });
        }

        res.json({ success: true, message: '上传成功', data: results });
    } catch (error) {
        console.error('上传错误:', error);
        res.json({ success: false, message: '上传失败：' + error.message });
    }
});

// 递归获取用户及所有下级人员ID
async function getSubordinateUserIds(pool, userId) {
    const [rows] = await pool.execute(`
        WITH RECURSIVE subordinates AS (
            SELECT id FROM person WHERE id = ?
            UNION ALL
            SELECT p.id FROM person p
            INNER JOIN subordinates s ON p.super_id = s.id
        )
        SELECT id FROM subordinates
    `, [userId]);
    return rows.map(r => r.id);
}

// 获取文件列表（支持类型筛选 + 用户权限递归）
app.get('/api/files', async (req, res) => {
    const { type, username } = req.query;

    if (!username) {
        return res.json({ success: false, message: '用户未登录' });
    }

    try {
        // 查询当前用户ID
        const [users] = await pool.execute(
            'SELECT id FROM person WHERE username = ?',
            [username]
        );
        if (users.length === 0) {
            return res.json({ success: false, message: '用户不存在' });
        }
        const userId = users[0].id;

        // 递归获取当前用户及所有下级人员ID
        const userIds = await getSubordinateUserIds(pool, userId);
        const placeholders = userIds.map(() => '?').join(',');

        let sql = `
            SELECT f.id, f.filename, f.file_type, f.file_ext, f.description,
                   f.file_size, f.oss_url, f.upload_time,
                   p.real_name AS uploader, f.dept_id
            FROM files f
            LEFT JOIN person p ON f.uploader_id = p.id
            WHERE f.status = 1
              AND f.uploader_id IN (${placeholders})
        `;
        const params = [...userIds];

        if (type && type !== 'all') {
            sql += ' AND f.file_type = ?';
            params.push(type);
        }

        sql += ' ORDER BY f.upload_time DESC';

        const [rows] = await pool.execute(sql, params);

        // 查询所有部门，构建层级路径
        const [depts] = await pool.execute('SELECT id, name, parent_id FROM department');
        const deptMap = {};
        depts.forEach(d => { deptMap[d.id] = d; });

        function getDeptPath(deptId) {
            const parts = [];
            let curr = deptMap[deptId];
            while (curr) {
                if (!curr.name.includes('公司')) {
                    parts.unshift(curr.name);
                }
                curr = deptMap[curr.parent_id];
            }
            return parts.join(' / ') || '—';
        }

        const data = rows.map(row => ({
            ...row,
            dept: getDeptPath(row.dept_id)
        }));

        res.json({ success: true, data });
    } catch (error) {
        console.error('查询文件列表错误:', error);
        res.json({ success: false, message: '查询失败：' + error.message });
    }
});

// 修改文件信息
app.put('/api/files/:id', async (req, res) => {
    const { id } = req.params;
    const { filename, description, file_type } = req.body;

    try {
        await pool.execute(
            'UPDATE files SET filename = ?, description = ?, file_type = ? WHERE id = ?',
            [filename, description, file_type, id]
        );
        res.json({ success: true, message: '修改成功' });
    } catch (error) {
        console.error('修改文件错误:', error);
        res.json({ success: false, message: '修改失败：' + error.message });
    }
});

// 删除文件（软删除）
app.delete('/api/files/:id', async (req, res) => {
    const { id } = req.params;

    try {
        await pool.execute(
            'UPDATE files SET status = 0 WHERE id = ?',
            [id]
        );
        res.json({ success: true, message: '删除成功' });
    } catch (error) {
        console.error('删除文件错误:', error);
        res.json({ success: false, message: '删除失败：' + error.message });
    }
});

const PORT = parseInt(process.env.PORT, 10);
const HOST = process.env.HOST || '0.0.0.0';
app.listen(PORT, HOST, () => {
    console.log(`服务器已启动，访问地址: http://${HOST}:${PORT}`);
});
