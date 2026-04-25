require('dotenv').config();
const mysql = require('mysql2/promise');
const bcrypt = require('bcrypt');

async function initPasswords() {
    const connection = await mysql.createConnection({
        host: process.env.DB_HOST,
        port: process.env.DB_PORT || 3306,
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        database: process.env.DB_DATABASE
    });

    const hashedPassword = await bcrypt.hash('123456', 10);

    const [rows] = await connection.execute('SELECT id, username FROM person');
    for (const row of rows) {
        await connection.execute(
            'UPDATE person SET password = ? WHERE id = ?',
            [hashedPassword, row.id]
        );
        console.log(`已更新用户 ${row.username} 的密码为 bcrypt 哈希（明文：123456）`);
    }

    await connection.end();
    console.log('密码初始化完成');
}

initPasswords().catch(console.error);
