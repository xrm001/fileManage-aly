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
            await loadFileList(activeType);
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
let sortField = 'id';
let sortOrder = 'desc'; // 'asc' | 'desc'

/* 从数据库加载文件列表 */
async function loadFileList(type = 'all') {
    const username = localStorage.getItem('currentUser');
    if (!username) return;
    try {
        const url = `/api/files?username=${encodeURIComponent(username)}${type !== 'all' ? '&type=' + encodeURIComponent(type) : ''}`;
        const response = await fetch(url);
        const result = await response.json();
        if (result.success) {
            listData = result.data.map(item => ({ ...item, type: item.file_type || '其他' }));
            applyClientFilter();
        } else {
            showToast(result.message || '加载失败');
            listData = [];
            applyClientFilter();
        }
    } catch (error) {
        console.error('加载列表失败:', error);
        showToast('加载列表失败');
        listData = [];
        applyClientFilter();
    }
}

function renderList() {
    const tbody = document.getElementById('listTableBody');
    tbody.innerHTML = '';

    const start = (currentPage - 1) * pageSize;
    const pageData = filteredData.slice(start, start + pageSize);

    if (pageData.length === 0) {
        const tr = document.createElement('tr');
        tr.innerHTML = `<td colspan="11" style="text-align:center;color:#999;padding:20px">暂无数据</td>`;
        tbody.appendChild(tr);
    } else {
        pageData.forEach(item => {
            const tr = document.createElement('tr');
            const isImage = item.file_type === '图片';
            const thumb = isImage
                ? `<img src="${item.oss_url}?x-oss-process=image/resize,m_lfit,h_150,w_150" alt="" style="max-width:120px;max-height:90px;object-fit:contain;" onclick="openPreview('${item.oss_url}')">`
                : `<span class="file-type-badge">${item.file_type || '—'}</span>`;
            tr.innerHTML = `
                <td>${item.id}</td>
                <td title="${item.filename}">${item.filename}</td>
                <td>${item.file_type || '—'}</td>
                <td>${item.file_ext || '—'}</td>
                <td class="desc-cell" title="${item.description || ''}">${item.description || '—'}</td>
                <td>${item.uploader || '—'}</td>
                <td class="dept-cell" title="${item.dept || ''}">${item.dept || '—'}</td>
                <td>${formatSize(item.file_size)}</td>
                <td>${item.upload_time || '—'}</td>
                <td class="thumb-cell">${thumb}</td>
                <td>
                    <div class="action-btns">
                        <button onclick="copyUrl(${item.id})">复制url</button>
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

/* 客户端搜索筛选 */
function applySort() {
    filteredData.sort((a, b) => {
        let va = a[sortField];
        let vb = b[sortField];
        if (typeof va === 'string') {
            va = va.toLowerCase();
            vb = vb.toLowerCase();
        }
        if (va === null || va === undefined) va = '';
        if (vb === null || vb === undefined) vb = '';
        if (va < vb) return sortOrder === 'asc' ? -1 : 1;
        if (va > vb) return sortOrder === 'asc' ? 1 : -1;
        return 0;
    });
}

function applyClientFilter() {
    const keyword = document.getElementById('searchKeyword').value.trim().toLowerCase();
    const uploader = document.getElementById('searchUploader').value.trim().toLowerCase();
    const dept = document.getElementById('searchDept').value.trim().toLowerCase();
    const startDate = document.getElementById('searchStart').value;
    const endDate = document.getElementById('searchEnd').value;

    filteredData = listData.filter(item => {
        if (keyword && !item.filename.toLowerCase().includes(keyword) && !(item.description || '').toLowerCase().includes(keyword)) return false;
        if (uploader && !(item.uploader || '').toLowerCase().includes(uploader)) return false;
        if (dept && !(item.dept || '').toLowerCase().includes(dept)) return false;
        if (startDate && item.upload_time && item.upload_time < startDate + ' 00:00:00') return false;
        if (endDate && item.upload_time && item.upload_time > endDate + ' 23:59:59') return false;
        return true;
    });
    applySort();
    currentPage = 1;
    renderList();
}

/* 编号表头点击排序 */
document.querySelector('#listTable thead th[data-sort="id"]').addEventListener('click', () => {
    if (sortField === 'id') {
        sortOrder = sortOrder === 'desc' ? 'asc' : 'desc';
    } else {
        sortField = 'id';
        sortOrder = 'desc';
    }
    // 更新表头箭头样式
    document.querySelectorAll('#listTable thead th[data-sort]').forEach(th => th.classList.remove('asc', 'desc'));
    const th = document.querySelector('#listTable thead th[data-sort="id"]');
    th.classList.add(sortOrder);
    applyClientFilter();
});

/* 标签切换 */
document.getElementById('typeTabs').addEventListener('click', e => {
    if (!e.target.classList.contains('tab')) return;
    document.querySelectorAll('.type-tabs .tab').forEach(t => t.classList.remove('active'));
    e.target.classList.add('active');
    activeType = e.target.dataset.type;
    loadFileList(activeType);
});

/* 搜索按钮 */
document.getElementById('searchBtn').addEventListener('click', applyClientFilter);
document.getElementById('resetBtn').addEventListener('click', () => {
    document.getElementById('searchKeyword').value = '';
    document.getElementById('searchUploader').value = '';
    document.getElementById('searchDept').value = '';
    document.getElementById('searchStart').value = '';
    document.getElementById('searchEnd').value = '';
    activeType = 'all';
    document.querySelectorAll('.type-tabs .tab').forEach(t => t.classList.remove('active'));
    document.querySelector('.type-tabs .tab[data-type="all"]').classList.add('active');
    loadFileList('all');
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

/* ===== 操作按钮 ===== */
function copyUrl(id) {
    const item = listData.find(d => d.id === id);
    if (item && item.oss_url) {
        navigator.clipboard.writeText(item.oss_url).then(() => {
            showToast('URL 已复制到剪贴板');
        }).catch(() => {
            showToast('复制失败');
        });
    }
}
function downloadFile(id) {
    const item = listData.find(d => d.id === id);
    if (item && item.oss_url) {
        window.open(item.oss_url, '_blank');
    } else {
        showToast('下载地址不存在');
    }
}

/* 修改弹框 */
let editingId = null;
const editModal = document.getElementById('editModal');
const editFilename = document.getElementById('editFilename');
const editFileType = document.getElementById('editFileType');
const editDescription = document.getElementById('editDescription');

function editFile(id) {
    const item = listData.find(d => d.id === id);
    if (!item) return;
    editingId = id;
    editFilename.value = item.filename || '';
    editFileType.value = item.file_type || '其他';
    editDescription.value = item.description || '';
    editModal.classList.add('show');
}

document.getElementById('editCancel').addEventListener('click', () => {
    editModal.classList.remove('show');
    editingId = null;
});

document.getElementById('editConfirm').addEventListener('click', async () => {
    if (!editingId) return;
    const body = {
        filename: editFilename.value.trim(),
        file_type: editFileType.value,
        description: editDescription.value.trim()
    };
    try {
        const response = await fetch(`/api/files/${editingId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        });
        const result = await response.json();
        if (result.success) {
            showToast('修改成功');
            editModal.classList.remove('show');
            editingId = null;
            await loadFileList(activeType);
        } else {
            showToast(result.message || '修改失败');
        }
    } catch (error) {
        showToast('修改出错');
    }
});

/* 删除确认弹窗 */
let deletingId = null;
const deleteModal = document.getElementById('deleteModal');

function deleteFile(id) {
    deletingId = id;
    deleteModal.classList.add('show');
}

document.getElementById('deleteCancel').addEventListener('click', () => {
    deleteModal.classList.remove('show');
    deletingId = null;
});

document.getElementById('deleteConfirm').addEventListener('click', async () => {
    if (!deletingId) return;
    try {
        const response = await fetch(`/api/files/${deletingId}`, { method: 'DELETE' });
        const result = await response.json();
        if (result.success) {
            showToast('删除成功');
            deleteModal.classList.remove('show');
            deletingId = null;
            await loadFileList(activeType);
        } else {
            showToast(result.message || '删除失败');
        }
    } catch (error) {
        showToast('删除出错');
    }
});

/* ===== 图片预览 ===== */
const previewOverlay = document.getElementById('previewOverlay');
const previewImage = document.getElementById('previewImage');
let previewScale = 1;

function openPreview(url) {
    previewImage.src = url;
    previewScale = 1;
    previewImage.style.transform = 'scale(1)';
    previewOverlay.classList.add('show');
}

previewOverlay.addEventListener('click', e => {
    if (e.target === previewOverlay) {
        previewOverlay.classList.remove('show');
        previewImage.src = '';
    }
});

previewOverlay.addEventListener('wheel', e => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? -0.1 : 0.1;
    previewScale = Math.max(0.2, Math.min(5, previewScale + delta));
    previewImage.style.transform = `scale(${previewScale})`;
}, { passive: false });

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
loadFileList('all');
