-- ============================================================
-- 公司文件管理系统 - 数据库初始化脚本
-- 数据库: db-01
-- 表: department, person, files
-- ============================================================

-- 1. 创建数据库（含连字符，需反引号包裹）
CREATE DATABASE IF NOT EXISTS `db-01` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

USE `db-01`;

-- 2. 创建部门表 department（多级树形结构，parent_id 自关联）
CREATE TABLE IF NOT EXISTS `department` (
    `id` INT PRIMARY KEY AUTO_INCREMENT COMMENT '部门ID',
    `name` VARCHAR(100) NOT NULL COMMENT '部门名称',
    `level` TINYINT NOT NULL DEFAULT 0 COMMENT '部门层级深度：0=公司，1=1级部门，2=2级部门...',
    `parent_id` INT DEFAULT NULL COMMENT '上级部门ID，NULL表示根节点（公司）',
    `sort_order` INT DEFAULT 0 COMMENT '同级排序号',
    `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
    CONSTRAINT `fk_dept_parent` FOREIGN KEY (`parent_id`) REFERENCES `department`(`id`) ON DELETE SET NULL,
    INDEX `idx_parent_id` (`parent_id`),
    INDEX `idx_level` (`level`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='部门表';

-- 3. 创建人员表 person
CREATE TABLE IF NOT EXISTS `person` (
    `id` INT PRIMARY KEY AUTO_INCREMENT COMMENT '人员ID',
    `username` VARCHAR(50) NOT NULL UNIQUE COMMENT '登录账号',
    `password` VARCHAR(255) NOT NULL COMMENT '登录密码（bcrypt哈希存储）',
    `real_name` VARCHAR(50) NOT NULL COMMENT '真实姓名',
    `email` VARCHAR(100) DEFAULT NULL COMMENT '邮箱',
    `phone` BIGINT DEFAULT NULL COMMENT '电话/手机号',
    `class` ENUM('super_admin','admin','manager','staff') DEFAULT 'staff' COMMENT '用户级别：超级管理员/系统管理员/部门经理/普通员工',
    `job` VARCHAR(100) DEFAULT NULL COMMENT '工作岗位',
    `dept_id` INT DEFAULT NULL COMMENT '所属部门ID',
    `super_id` INT DEFAULT NULL COMMENT '直属上级ID',
    `status` TINYINT DEFAULT 1 COMMENT '状态：1=启用，0=禁用',
    `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
    CONSTRAINT `fk_person_dept` FOREIGN KEY (`dept_id`) REFERENCES `department`(`id`) ON DELETE SET NULL,
    CONSTRAINT `fk_person_super` FOREIGN KEY (`super_id`) REFERENCES `person`(`id`) ON DELETE SET NULL,
    INDEX `idx_username` (`username`),
    INDEX `idx_dept_id` (`dept_id`),
    INDEX `idx_super_id` (`super_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='人员表';

-- 4. 创建文件表 files
CREATE TABLE IF NOT EXISTS `files` (
    `id` INT PRIMARY KEY AUTO_INCREMENT COMMENT '文件记录ID',
    `file_name` VARCHAR(255) NOT NULL COMMENT '上传时的原始文件名',
    `file_ext` VARCHAR(20) DEFAULT NULL COMMENT '文件扩展名（如 pdf, docx）',
    `description` VARCHAR(500) DEFAULT NULL COMMENT '文件描述',
    `size` BIGINT NOT NULL DEFAULT 0 COMMENT '文件大小（字节）',
    `oss_url` VARCHAR(500) NOT NULL COMMENT '阿里云OSS访问地址',
    `uploader_id` INT NOT NULL COMMENT '上传人ID',
    `dept_id` INT DEFAULT NULL COMMENT '文件所属部门ID',
    `status` TINYINT DEFAULT 1 COMMENT '文件状态：1=正常，0=已删除/禁用',
    `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP COMMENT '上传时间',
    `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '修改时间',
    CONSTRAINT `fk_files_uploader` FOREIGN KEY (`uploader_id`) REFERENCES `person`(`id`) ON DELETE CASCADE,
    CONSTRAINT `fk_files_dept` FOREIGN KEY (`dept_id`) REFERENCES `department`(`id`) ON DELETE SET NULL,
    INDEX `idx_uploader_id` (`uploader_id`),
    INDEX `idx_files_dept_id` (`dept_id`),
    INDEX `idx_files_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='文件表';

-- ============================================================
-- 5. 插入虚拟数据 - 部门（11条）
-- ============================================================
INSERT INTO `department` (`id`, `name`, `level`, `parent_id`, `sort_order`) VALUES
(1, '总公司', 0, NULL, 1),
(2, '技术研发中心', 1, 1, 1),
(3, '市场营销部', 1, 1, 2),
(4, '人力资源部', 1, 1, 3),
(5, '后端开发组', 2, 2, 1),
(6, '前端开发组', 2, 2, 2),
(7, '产品部', 2, 2, 3),
(8, '品牌运营组', 2, 3, 1),
(9, '招聘培训组', 2, 4, 1),
(10, 'Java开发小组', 3, 5, 1),
(11, '运维保障小组', 3, 5, 2);

-- ============================================================
-- 6. 插入虚拟数据 - 人员（12条）
-- ============================================================
INSERT INTO `person` (`id`, `username`, `password`, `real_name`, `email`, `phone`, `class`, `job`, `dept_id`, `super_id`, `status`) VALUES
(1, 'zhangsan', '$2b$10$abcdefghijklmnopqrstu', '张三', 'zhangsan@company.com', 13800138001, 'super_admin', '总经理', 1, NULL, 1),
(2, 'lisi', '$2b$10$abcdefghijklmnopqrstu', '李四', 'lisi@company.com', 13800138002, 'manager', '技术总监', 2, 1, 1),
(3, 'wangwu', '$2b$10$abcdefghijklmnopqrstu', '王五', 'wangwu@company.com', 13800138003, 'manager', '后端主管', 5, 2, 1),
(4, 'zhaoliu', '$2b$10$abcdefghijklmnopqrstu', '赵六', 'zhaoliu@company.com', 13800138004, 'staff', 'Java工程师', 10, 3, 1),
(5, 'sunqi', '$2b$10$abcdefghijklmnopqrstu', '孙七', 'sunqi@company.com', 13800138005, 'staff', '运维工程师', 11, 3, 1),
(6, 'zhouba', '$2b$10$abcdefghijklmnopqrstu', '周八', 'zhouba@company.com', 13800138006, 'manager', '市场总监', 3, 1, 1),
(7, 'wujiu', '$2b$10$abcdefghijklmnopqrstu', '吴九', 'wujiu@company.com', 13800138007, 'staff', '品牌专员', 8, 6, 1),
(8, 'zhengshi', '$2b$10$abcdefghijklmnopqrstu', '郑十', 'zhengshi@company.com', 13800138008, 'manager', 'HR经理', 4, 1, 1),
(9, 'qianshiyi', '$2b$10$abcdefghijklmnopqrstu', '钱十一', 'qianshiyi@company.com', 13800138009, 'staff', '招聘专员', 9, 8, 1),
(10, 'chenshier', '$2b$10$abcdefghijklmnopqrstu', '陈十二', 'chenshier@company.com', 13800138010, 'staff', '前端工程师', 6, 2, 1),
(11, 'liushisan', '$2b$10$abcdefghijklmnopqrstu', '刘十三', 'liushisan@company.com', 13800138011, 'admin', '系统管理员', 1, 1, 1),
(12, 'wushisi', '$2b$10$abcdefghijklmnopqrstu', '吴十四', 'wushisi@company.com', 13800138012, 'staff', '产品经理', 7, 2, 1);

-- ============================================================
-- 7. 插入虚拟数据 - 文件（12条）
-- ============================================================
INSERT INTO `files` (`id`, `file_name`, `file_ext`, `description`, `size`, `oss_url`, `uploader_id`, `dept_id`, `status`) VALUES
(1, '2024年度总结.pdf', 'pdf', '公司年度总结报告', 2048000, 'https://company-files.oss-cn-hangzhou.aliyuncs.com/files/2024-summary.pdf', 1, 1, 1),
(2, '技术架构设计.docx', 'docx', '系统技术架构方案', 1536000, 'https://company-files.oss-cn-hangzhou.aliyuncs.com/files/tech-arch.docx', 2, 2, 1),
(3, 'API接口文档.pdf', 'pdf', '后端API设计文档', 1024000, 'https://company-files.oss-cn-hangzhou.aliyuncs.com/files/api-doc.pdf', 3, 5, 1),
(4, '项目排期表.xlsx', 'xlsx', 'Q1项目排期', 512000, 'https://company-files.oss-cn-hangzhou.aliyuncs.com/files/schedule-q1.xlsx', 4, 10, 1),
(5, '服务器清单.xlsx', 'xlsx', '服务器资产清单', 768000, 'https://company-files.oss-cn-hangzhou.aliyuncs.com/files/server-list.xlsx', 5, 11, 1),
(6, '市场推广方案.pptx', 'pptx', '年度推广计划', 3072000, 'https://company-files.oss-cn-hangzhou.aliyuncs.com/files/marketing-plan.pptx', 6, 3, 1),
(7, '品牌设计稿.zip', 'zip', '品牌VI设计源文件', 10240000, 'https://company-files.oss-cn-hangzhou.aliyuncs.com/files/brand-vi.zip', 7, 8, 1),
(8, '员工手册.pdf', 'pdf', '新员工入职手册', 2560000, 'https://company-files.oss-cn-hangzhou.aliyuncs.com/files/employee-handbook.pdf', 8, 4, 1),
(9, '面试评估表.docx', 'docx', '面试官评估模板', 384000, 'https://company-files.oss-cn-hangzhou.aliyuncs.com/files/interview-form.docx', 9, 9, 1),
(10, '前端开发规范.pdf', 'pdf', '前端代码规范', 1280000, 'https://company-files.oss-cn-hangzhou.aliyuncs.com/files/fe-standard.pdf', 10, 6, 1),
(11, '系统操作手册.pdf', 'pdf', '文件系统使用说明', 1792000, 'https://company-files.oss-cn-hangzhou.aliyuncs.com/files/user-manual.pdf', 11, 1, 1),
(12, '产品需求文档.docx', 'docx', '文件管理模块PRD', 2048000, 'https://company-files.oss-cn-hangzhou.aliyuncs.com/files/file-module-prd.docx', 12, 7, 1);
