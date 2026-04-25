/* ===== 文件类型映射 ===== */
const TYPE_MAP = {
    Word: ['doc', 'docx'],
    Excel: ['xls', 'xlsx', 'csv'],
    PPT: ['ppt', 'pptx'],
    PDF: ['pdf'],
    图片: ['jpg', 'jpeg', 'png', 'bmp', 'gif', 'tif', 'tiff', 'webp', 'psd', 'ai', 'svg'],
    '3D模型': ['obj', 'fbx', 'stl', '3ds', 'c4d', 'glb', 'blend'],
    视频: ['mp4', 'avi', 'wmv', 'mov', 'flv', 'webm', 'm4v', 'mkv'],
    音频: ['mp3', 'wav', 'aac', 'm4a', 'flac']
};
const ALL_TYPES = ['Word', 'Excel', 'PPT', 'PDF', '图片', '3D模型', '视频', '音频', '其他'];

function getFileType(ext) {
    const e = ext.toLowerCase().replace(/^\./, '');
    for (const [type, exts] of Object.entries(TYPE_MAP)) {
        if (exts.includes(e)) return type;
    }
    return '其他';
}

function formatSize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    if (bytes < 1024 * 1024 * 1024) return (bytes / 1024 / 1024).toFixed(2) + ' MB';
    return (bytes / 1024 / 1024 / 1024).toFixed(2) + ' GB';
}

/* ===== 中央提示框 ===== */
function showToast(msg, duration = 2000) {
    const toast = document.getElementById('centerToast');
    toast.textContent = msg;
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), duration);
}

/* ===== 上传区逻辑 ===== */
const fileInput = document.getElementById('fileInput');
const dropzone = document.getElementById('dropzone');
const uploadTableBody = document.getElementById('uploadTableBody');
const emptyTip = document.getElementById('emptyTip');
const submitBtn = document.getElementById('submitBtn');
let selectedFiles = [];

function updateSubmitState() {
    const rows = uploadTableBody.querySelectorAll('tr');
    let valid = rows.length > 0;
    rows.forEach(row => {
        const name = row.querySelector('.file-name-input').value.trim();
        const type = row.querySelector('.file-type-select').value;
        if (!name || !type) valid = false;
    });
    submitBtn.disabled = !valid;
}

function renderUploadTable() {
    uploadTableBody.innerHTML = '';
    if (selectedFiles.length === 0) {
        emptyTip.style.display = 'block';
        updateSubmitState();
        return;
    }
    emptyTip.style.display = 'none';
    selectedFiles.forEach((fileObj, idx) => {
        const ext = fileObj.name.split('.').pop();
        const autoType = getFileType(ext);
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td><input type="text" class="file-name-input" value="${fileObj.name}" placeholder="文件名"></td>
            <td>
                <select class="file-type-select">
                    ${ALL_TYPES.map(t => `<option value="${t}" ${t === autoType ? 'selected' : ''}>${t}</option>`).join('')}
                </select>
            </td>
            <td><textarea class="file-desc-input" rows="2" placeholder="请输入文件描述"></textarea></td>
            <td><button class="delete-row-btn" data-idx="${idx}">删除</button></td>
        `;
        uploadTableBody.appendChild(tr);

        tr.querySelector('.file-name-input').addEventListener('input', updateSubmitState);
        tr.querySelector('.file-type-select').addEventListener('change', updateSubmitState);
        tr.querySelector('.delete-row-btn').addEventListener('click', () => {
            selectedFiles.splice(idx, 1);
            renderUploadTable();
        });
    });
    updateSubmitState();
}

function handleFiles(files) {
    const added = [];
    for (const file of files) {
        if (file.size > 100 * 1024 * 1024) {
            showToast(`文件 ${file.name} 超过100MB，已跳过`);
            continue;
        }
        added.push(file);
    }
    if (added.length) {
        selectedFiles = selectedFiles.concat(added);
        renderUploadTable();
    }
}

dropzone.addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', e => handleFiles(e.target.files));

dropzone.addEventListener('dragover', e => {
    e.preventDefault();
    dropzone.classList.add('dragover');
});
dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
dropzone.addEventListener('drop', e => {
    e.preventDefault();
    dropzone.classList.remove('dragover');
    handleFiles(e.dataTransfer.files);
});

/* 提交上传 */
submitBtn.addEventListener('click', async () => {
    const username = localStorage.getItem('currentUser');
    if (!username) {
        showToast('用户未登录，请先登录');
        return;
    }

    const rows = uploadTableBody.querySelectorAll('tr');
    if (rows.length === 0) {
        showToast('请先添加文件');
        return;
    }

    const formData = new FormData();
    formData.append('username', username);

    rows.forEach((row, idx) => {
        const name = row.querySelector('.file-name-input').value.trim();
        const type = row.querySelector('.file-type-select').value;
        const desc = row.querySelector('.file-desc-input').value.trim();
        formData.append('files', selectedFiles[idx]);
        formData.append('fileNames', name);
        formData.append('fileTypes', type);
        formData.append('descriptions', desc);
    });

    const overlay = document.getElementById('uploadOverlay');
    overlay.classList.add('show');

    try {
        const response = await fetch('/api/upload', {
            method: 'POST',
            body: formData
        });
        const result = await response.json();
        overlay.classList.remove('show');

        if (result.success) {
            showToast('上传成功！', 2500);
            selectedFiles = [];
            renderUploadTable();
            // 刷新列表
            await loadFileList();
        } else {
            showToast(result.message || '上传失败');
        }
    } catch (error) {
        overlay.classList.remove('show');
        showToast('上传出错：' + error.message);
    }
});

/* 从数据库加载文件列表 */
async function loadFileList() {
    try {
        const response = await fetch('/api/files');
        const result = await response.json();
        if (result.success) {
            listData = result.data.map(item => ({
                ...item,
                type: item.file_type || '其他'
            }));
            applyFilter();
        }
    } catch (error) {
        console.error('加载列表失败:', error);
    }
}

/* ===== 列表区逻辑 ===== */
let listData = [];
let filteredData = [];
let currentPage = 1;
let pageSize = 20;
let activeType = 'all';

/* 虚拟数据（12条） */
function initMockData() {
    const mock = [
        { id: 1, filename: '2024年度总结.pdf', file_type: 'PDF', file_ext: 'pdf', description: '公司年度总结报告', file_size: 2048000, uploader: '张三', dept: '总公司', upload_time: '2024-03-15 09:30:00' },
        { id: 2, filename: '技术架构设计.docx', file_type: 'Word', file_ext: 'docx', description: '系统技术架构方案', file_size: 1536000, uploader: '李四', dept: '技术研发中心', upload_time: '2024-03-16 14:20:00' },
        { id: 3, filename: 'API接口文档.pdf', file_type: 'PDF', file_ext: 'pdf', description: '后端API设计文档', file_size: 1024000, uploader: '王五', dept: '后端开发组', upload_time: '2024-03-17 10:10:00' },
        { id: 4, filename: '项目排期表.xlsx', file_type: 'Excel', file_ext: 'xlsx', description: 'Q1项目排期', file_size: 512000, uploader: '赵六', dept: 'Java开发小组', upload_time: '2024-03-18 16:45:00' },
        { id: 5, filename: '服务器清单.xlsx', file_type: 'Excel', file_ext: 'xlsx', description: '服务器资产清单', file_size: 768000, uploader: '孙七', dept: '运维保障小组', upload_time: '2024-03-19 11:00:00' },
        { id: 6, filename: '市场推广方案.pptx', file_type: 'PPT', file_ext: 'pptx', description: '年度推广计划', file_size: 3072000, uploader: '周八', dept: '市场营销部', upload_time: '2024-03-20 09:00:00' },
        { id: 7, filename: '品牌设计稿.zip', file_type: '其他', file_ext: 'zip', description: '品牌VI设计源文件', file_size: 10240000, uploader: '吴九', dept: '品牌运营组', upload_time: '2024-03-21 15:30:00' },
        { id: 8, filename: '员工手册.pdf', file_type: 'PDF', file_ext: 'pdf', description: '新员工入职手册', file_size: 2560000, uploader: '郑十', dept: '人力资源部', upload_time: '2024-03-22 08:50:00' },
        { id: 9, filename: '面试评估表.docx', file_type: 'Word', file_ext: 'docx', description: '面试官评估模板', file_size: 384000, uploader: '钱十一', dept: '招聘培训组', upload_time: '2024-03-23 13:15:00' },
        { id: 10, filename: '前端开发规范.pdf', file_type: 'PDF', file_ext: 'pdf', description: '前端代码规范', file_size: 1280000, uploader: '陈十二', dept: '前端开发组', upload_time: '2024-03-24 17:00:00' },
        { id: 11, filename: '系统操作手册.pdf', file_type: 'PDF', file_ext: 'pdf', description: '文件系统使用说明', file_size: 1792000, uploader: '刘十三', dept: '总公司', upload_time: '2024-03-25 10:40:00' },
        { id: 12, filename: '产品需求文档.docx', file_type: 'Word', file_ext: 'docx', description: '文件管理模块PRD', file_size: 2048000, uploader: '吴十四', dept: '产品部', upload_time: '2024-03-26 14:00:00' }
    ];
    listData = mock;
    filteredData = [...listData];
}

function renderList() {
    const tbody = document.getElementById('listTableBody');
    tbody.innerHTML = '';

    const start = (currentPage - 1) * pageSize;
    const pageData = filteredData.slice(start, start + pageSize);

    if (pageData.length === 0) {
        const tr = document.createElement('tr');
        tr.innerHTML = `<td colspan="10" style="text-align:center;color:#999;padding:20px">暂无数据</td>`;
        tbody.appendChild(tr);
    } else {
        pageData.forEach(item => {
            const tr = document.createElement('tr');
            const isImage = item.type === '图片';
            const thumb = isImage
                ? `<img src="https://placehold.co/50x40/2b579a/fff?text=${item.file_ext}" alt="">`
                : `<span class="no-thumb">—</span>`;
            tr.innerHTML = `
                <td>${item.id}</td>
                <td title="${item.filename}">${item.filename}</td>
                <td>${item.file_type}</td>
                <td class="desc-cell" title="${item.description}">${item.description}</td>
                <td>${item.uploader}</td>
                <td>${item.dept}</td>
                <td>${formatSize(item.file_size)}</td>
                <td>${item.upload_time}</td>
                <td class="thumb-cell">${thumb}</td>
                <td>
                    <div class="action-btns">
                        <button onclick="copyUrl(${item.id})">复制URL</button>
                        <button onclick="downloadFile(${item.id})">下载</button>
                        <button onclick="editFile(${item.id})">修改</button>
                        <button onclick="deleteFile(${item.id})">删除</button>
                    </div>
                </td>
            `;
            tbody.appendChild(tr);
        });
    }

    const totalPages = Math.max(1, Math.ceil(filteredData.length / pageSize));
    document.getElementById('pageInfo').textContent = `第 ${currentPage} 页 / 共 ${totalPages} 页`;
    document.getElementById('prevPage').disabled = currentPage <= 1;
    document.getElementById('nextPage').disabled = currentPage >= totalPages;
}

/* 筛选 */
function applyFilter() {
    const keyword = document.getElementById('searchKeyword').value.trim().toLowerCase();
    const uploader = document.getElementById('searchUploader').value.trim().toLowerCase();
    const dept = document.getElementById('searchDept').value.trim().toLowerCase();
    const startDate = document.getElementById('searchStart').value;
    const endDate = document.getElementById('searchEnd').value;

    filteredData = listData.filter(item => {
        if (activeType !== 'all' && item.file_type !== activeType) return false;
        if (keyword && !item.filename.toLowerCase().includes(keyword) && !item.description.toLowerCase().includes(keyword)) return false;
        if (uploader && !item.uploader.toLowerCase().includes(uploader)) return false;
        if (dept && !item.dept.toLowerCase().includes(dept)) return false;
        if (startDate && item.upload_time < startDate + ' 00:00:00') return false;
        if (endDate && item.upload_time > endDate + ' 23:59:59') return false;
        return true;
    });
    currentPage = 1;
    renderList();
}

/* 标签切换 */
document.getElementById('typeTabs').addEventListener('click', e => {
    if (!e.target.classList.contains('tab')) return;
    document.querySelectorAll('.type-tabs .tab').forEach(t => t.classList.remove('active'));
    e.target.classList.add('active');
    activeType = e.target.dataset.type;
    applyFilter();
});

/* 搜索按钮 */
document.getElementById('searchBtn').addEventListener('click', applyFilter);
document.getElementById('resetBtn').addEventListener('click', () => {
    document.getElementById('searchKeyword').value = '';
    document.getElementById('searchUploader').value = '';
    document.getElementById('searchDept').value = '';
    document.getElementById('searchStart').value = '';
    document.getElementById('searchEnd').value = '';
    activeType = 'all';
    document.querySelectorAll('.type-tabs .tab').forEach(t => t.classList.remove('active'));
    document.querySelector('.type-tabs .tab[data-type="all"]').classList.add('active');
    applyFilter();
});

/* 分页 */
document.getElementById('prevPage').addEventListener('click', () => {
    if (currentPage > 1) { currentPage--; renderList(); }
});
document.getElementById('nextPage').addEventListener('click', () => {
    const totalPages = Math.ceil(filteredData.length / pageSize);
    if (currentPage < totalPages) { currentPage++; renderList(); }
});
document.getElementById('pageSize').addEventListener('change', e => {
    pageSize = parseInt(e.target.value);
    currentPage = 1;
    renderList();
});

/* 操作按钮 */
function copyUrl(id) {
    const item = listData.find(d => d.id === id);
    if (item) {
        navigator.clipboard.writeText(`https://example.com/files/${id}`).then(() => {
            showToast('URL 已复制到剪贴板');
        });
    }
}
function downloadFile(id) {
    showToast('开始下载文件');
}
function editFile(id) {
    showToast('编辑功能暂未开放');
}
function deleteFile(id) {
    if (!confirm('确定删除该文件吗？')) return;
    listData = listData.filter(d => d.id !== id);
    applyFilter();
    showToast('删除成功');
}

/* ===== 顶部用户信息 & 退出 ===== */
const currentUserName = localStorage.getItem('currentUser');
if (currentUserName) {
    document.getElementById('currentUserName').textContent = currentUserName;
} else {
    window.location.href = '/';
}

document.getElementById('logoutBtn').addEventListener('click', () => {
    localStorage.removeItem('currentUser');
    window.location.href = '/';
});

/* ===== 初始化 ===== */
initMockData();
renderList();
