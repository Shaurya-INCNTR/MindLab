// Admin Dashboard JavaScript
class AdminDashboard {
    constructor() {
        this.currentUser = null;
        this.currentTable = null;
        this.currentPage = 1;
        this.recordsPerPage = 10;
        this.totalRecords = 0;
        this.tables = [];
        this.tableData = [];
        this.editingRecord = null;
        
        // API Base URL - adjust as needed
        // Force IP address instead of hostname for consistency
        this.apiUrl = 'http://YOUR_PROD_SERVER_IP:8080';
        
        // Debug: Log the API URL
        //('API URL set to:', this.apiUrl);
        
        this.init();
    }
    
    init() {
        this.setupEventListeners();
        this.checkAuthStatus();
    }
    
    setupEventListeners() {
        // Login form
        const loginForm = document.getElementById('loginForm');
        if (loginForm) {
            loginForm.addEventListener('submit', (e) => this.handleLogin(e));
        }
        
        // Search functionality
        const globalSearch = document.getElementById('globalSearch');
        if (globalSearch) {
            globalSearch.addEventListener('input', (e) => this.handleGlobalSearch(e));
        }
        
        const tableSearch = document.getElementById('tableSearch');
        if (tableSearch) {
            tableSearch.addEventListener('input', (e) => this.handleTableSearch(e));
        }
        
        // Records per page
        const recordsPerPage = document.getElementById('recordsPerPage');
        if (recordsPerPage) {
            recordsPerPage.addEventListener('change', (e) => this.changeRecordsPerPage(e));
        }
        
        // Modal form
        const recordForm = document.getElementById('recordForm');
        if (recordForm) {
            recordForm.addEventListener('submit', (e) => this.handleFormSubmit(e));
        }
        
        // Outside click to close dropdowns
        document.addEventListener('click', (e) => this.handleOutsideClick(e));
        
        // Keyboard shortcuts
        document.addEventListener('keydown', (e) => this.handleKeyboardShortcuts(e));
    }
    
    checkAuthStatus() {
        const token = localStorage.getItem('adminToken');
        if (token) {
            this.showDashboard();
            this.loadTables();
        } else {
            this.showLogin();
        }
    }
    
    async handleLogin(e) {
        e.preventDefault();
        
        const username = document.getElementById('username').value;
        const password = document.getElementById('password').value;
        
        //('Login attempt:', { username, apiUrl: this.apiUrl });
        this.showLoading(true);
        
        try {
            const loginUrl = `${this.apiUrl}/admin/login`;
           //console.log('Making request to:', loginUrl);
            
            const response = await fetch(loginUrl, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ username, password })
            });
            
            //console.log('Response received:', response.status, response.statusText);
            
            const data = await response.json();
            //console.log('Response data:', data);
            
            if (response.ok && data.success) {
                this.currentUser = data.user;
                localStorage.setItem('adminToken', data.token);
                localStorage.setItem('adminUser', JSON.stringify(data.user));
                
                this.showToast('Login successful!', 'success');
                this.showDashboard();
                this.loadTables();
            } else {
                this.showError(data.error || 'Invalid credentials');
            }
        } catch (error) {
            console.error('Login error:', error);
            console.error('Error details:', error.message, error.stack);
            this.showError(`Network error: ${error.message}. Please try again.`);
        } finally {
            this.showLoading(false);
        }
    }
    
    async loadTables() {
        this.showLoading(true);
        
        try {
            const response = await fetch(`${this.apiUrl}/admin/tables`, {
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('adminToken')}`
                }
            });
            
            const data = await response.json();
            
            if (response.ok) {
                this.tables = data.tables;
                this.renderTablesList();
                this.updateStats();
            } else {
                this.showToast('Failed to load tables', 'error');
            }
        } catch (error) {
            console.error('Error loading tables:', error);
            this.showToast('Network error loading tables', 'error');
        } finally {
            this.showLoading(false);
        }
    }
    
    renderTablesList() {
        const tablesList = document.getElementById('tablesList');
        if (!tablesList) return;
        
        tablesList.innerHTML = '';
        
        this.tables.forEach(table => {
            const li = document.createElement('li');
            li.innerHTML = `
                <a href="#" data-table="${table.name}" onclick="dashboard.selectTable('${table.name}')">
                    <i class="fas fa-table"></i>
                    <span>${table.name}</span>
                    <small>(${table.record_count || 0})</small>
                </a>
            `;
            tablesList.appendChild(li);
        });
    }
    
    async selectTable(tableName) {
        this.currentTable = tableName;
        this.currentPage = 1;
        
        // Update active table in sidebar
        document.querySelectorAll('.tables-list a').forEach(a => a.classList.remove('active'));
        document.querySelector(`[data-table="${tableName}"]`).classList.add('active');
        
        // Update header title
        document.getElementById('currentTableTitle').textContent = `Table: ${tableName}`;
        
        // Show table view, hide welcome screen
        document.getElementById('welcomeScreen').classList.add('hidden');
        document.getElementById('tableView').classList.remove('hidden');
        
        await this.loadTableData();
    }
    
    async loadTableData() {
        if (!this.currentTable) return;
        
        this.showLoading(true);
        
        try {
            const params = new URLSearchParams({
                page: this.currentPage,
                limit: this.recordsPerPage,
                search: document.getElementById('tableSearch')?.value || ''
            });
            
            const response = await fetch(`${this.apiUrl}/admin/table/${this.currentTable}?${params}`, {
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('adminToken')}`
                }
            });
            
            const data = await response.json();
            
            if (response.ok) {
                this.tableData = data.data;
                this.tableColumns = data.columns;
                this.totalRecords = data.total;
                this.renderTable(data.columns);
                this.updatePagination();
            } else {
                this.showToast('Failed to load table data', 'error');
            }
        } catch (error) {
            console.error('Error loading table data:', error);
            this.showToast('Network error loading data', 'error');
        } finally {
            this.showLoading(false);
        }
    }
    
    renderTable(columns) {
        const tableHead = document.getElementById('tableHead');
        const tableBody = document.getElementById('tableBody');
        
        if (!tableHead || !tableBody) return;
        
        // Force table container to have fixed width and show scrollbar
        const tableContainer = document.querySelector('.table-container');
        const dataTable = document.querySelector('.data-table');
        
        if (tableContainer && dataTable) {
            // Get the available viewport width
            const viewportWidth = window.innerWidth;
            const sidebarWidth = 250; // Approximate sidebar width
            const padding = 40; // Account for padding and margins
            const availableWidth = viewportWidth - sidebarWidth - padding;
            
            // Set container width to use most of available space but allow scrolling
            tableContainer.style.overflowX = 'auto';
            tableContainer.style.width = `${Math.max(availableWidth, 800)}px`; // Min 800px, use available space
            tableContainer.style.maxWidth = '100%';
            
            // Let table size naturally without constraint
            dataTable.style.width = 'auto';
            dataTable.style.minWidth = 'max-content'; // Ensure table takes space it needs
            
            // Debug logging
            setTimeout(() => {
                const containerWidth = tableContainer.offsetWidth;
                const tableWidth = dataTable.offsetWidth;
                //console.log(`Container width: ${containerWidth}px, Table width: ${tableWidth}px`);
                //console.log(`Should show scrollbar: ${tableWidth > containerWidth}`);
            }, 100);
        }
        
        // Render header
        tableHead.innerHTML = `
            <tr>
                <th>
                    <input type="checkbox" onchange="dashboard.toggleAllRows(this)">
                </th>
                ${columns.map(col => `
                    <th>
                        ${col.column_name}
                        <small style="display: block; font-weight: normal; opacity: 0.7;">
                            ${col.data_type}${col.is_nullable === 'NO' ? ' *' : ''}
                        </small>
                    </th>
                `).join('')}
                <th>Actions</th>
            </tr>
        `;
        
        // Render body
        tableBody.innerHTML = '';
        
        this.tableData.forEach((row, index) => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td>
                    <input type="checkbox" value="${index}" onchange="dashboard.toggleRow(this)">
                </td>
                ${columns.map(col => `
                    <td title="${this.formatCellValue(row[col.column_name])}">
                        ${this.formatCellValue(row[col.column_name])}
                    </td>
                `).join('')}
                <td>
                    <div class="action-buttons">
                        <button class="btn btn-sm btn-outline" onclick="dashboard.editRecord(${index})" title="Edit">
                            <i class="fas fa-edit"></i>
                        </button>
                        <button class="btn btn-sm btn-error" onclick="dashboard.deleteRecord(${index})" title="Delete">
                            <i class="fas fa-trash"></i>
                        </button>
                    </div>
                </td>
            `;
            tableBody.appendChild(tr);
        });
        
        // Add styles for action buttons and table scrolling
        if (!document.querySelector('#table-dynamic-styles')) {
            const style = document.createElement('style');
            style.id = 'table-dynamic-styles';
            style.textContent = `
                .btn-sm { padding: 0.25rem 0.5rem; font-size: 0.75rem; }
                .action-buttons { display: flex; gap: 0.25rem; }
                .cell-content { 
                    white-space: nowrap; 
                    overflow: visible;
                    min-width: 120px;
                }
                .table-container {
                    overflow-x: auto !important;
                    overflow-y: visible !important;
                    border: 1px solid #e5e7eb;
                    border-radius: 8px;
                    margin: 0;
                    padding: 0;
                }
                .table-container-wrapper {
                    width: 100%;
                    overflow: visible;
                }
                .table-container::-webkit-scrollbar {
                    height: 12px;
                }
                .table-container::-webkit-scrollbar-track {
                    background: #f1f1f1;
                    border-radius: 6px;
                }
                .table-container::-webkit-scrollbar-thumb {
                    background: #888;
                    border-radius: 6px;
                }
                .table-container::-webkit-scrollbar-thumb:hover {
                    background: #555;
                }
                .data-table {
                    white-space: nowrap;
                }
                .data-table th,
                .data-table td {
                    white-space: nowrap;
                    min-width: 100px;
                }
                .selected-row {
                    background-color: #e3f2fd !important;
                    border-left: 4px solid #2196f3 !important;
                    color: #1565c0 !important;
                }
                .selected-row td {
                    color: #1565c0 !important;
                }
                .selected-row:hover {
                    background-color: #bbdefb !important;
                    color: #0d47a1 !important;
                }
                .selected-row:hover td {
                    color: #0d47a1 !important;
                }
                .data-table tbody tr:hover {
                    background-color: #f5f5f5;
                }
                .selected-row:hover {
                    background-color: #bbdefb !important;
                }
            `;
            document.head.appendChild(style);
        }
    }
    
    formatCellValue(value) {
        if (value === null || value === undefined) return '<em>NULL</em>';
        if (typeof value === 'boolean') return value ? 'true' : 'false';
        if (typeof value === 'string' && value.length > 50) {
            return value.substring(0, 50) + '...';
        }
        return String(value);
    }
    
    updatePagination() {
        const totalPages = Math.ceil(this.totalRecords / this.recordsPerPage);
        
        // Update pagination info
        const start = (this.currentPage - 1) * this.recordsPerPage + 1;
        const end = Math.min(this.currentPage * this.recordsPerPage, this.totalRecords);
        document.getElementById('paginationInfo').textContent = 
            `Showing ${start}-${end} of ${this.totalRecords} records`;
        
        // Update page numbers
        const pageNumbers = document.getElementById('pageNumbers');
        pageNumbers.innerHTML = '';
        
        const maxPages = 5;
        let startPage = Math.max(1, this.currentPage - Math.floor(maxPages / 2));
        let endPage = Math.min(totalPages, startPage + maxPages - 1);
        
        if (endPage - startPage < maxPages - 1) {
            startPage = Math.max(1, endPage - maxPages + 1);
        }
        
        for (let i = startPage; i <= endPage; i++) {
            const button = document.createElement('button');
            button.textContent = i;
            button.className = i === this.currentPage ? 'active' : '';
            button.onclick = () => this.goToPage(i);
            pageNumbers.appendChild(button);
        }
        
        // Update prev/next buttons
        document.getElementById('prevPage').disabled = this.currentPage === 1;
        document.getElementById('nextPage').disabled = this.currentPage === totalPages;
    }
    
    goToPage(page) {
        this.currentPage = page;
        this.loadTableData();
    }
    
    previousPage() {
        if (this.currentPage > 1) {
            this.currentPage--;
            this.loadTableData();
        }
    }
    
    nextPage() {
        const totalPages = Math.ceil(this.totalRecords / this.recordsPerPage);
        if (this.currentPage < totalPages) {
            this.currentPage++;
            this.loadTableData();
        }
    }
    
    changeRecordsPerPage(e) {
        this.recordsPerPage = parseInt(e.target.value);
        this.currentPage = 1;
        this.loadTableData();
    }
    
    async addNewRecord(isEdit = false) {
        if (!this.currentTable) return;
        
        if (!isEdit) {
            this.editingRecord = null;
        }
        
        try {
            const response = await fetch(`${this.apiUrl}/admin/table/${this.currentTable}/schema`, {
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('adminToken')}`
                }
            });
            
            const data = await response.json();
            
            if (response.ok) {
                this.showRecordModal('Add New Record', data.columns);
            } else {
                this.showToast('Failed to load table schema', 'error');
            }
        } catch (error) {
            console.error('Error loading schema:', error);
            this.showToast('Network error', 'error');
        }
    }
    
    editRecord(index) {
        this.editingRecord = this.tableData[index];
        
        // Get table schema and show modal
        this.addNewRecord(true).then(() => {
            // Pre-fill form with existing data
            const formFields = document.getElementById('formFields');
            const inputs = formFields.querySelectorAll('input, textarea, select');
            
            inputs.forEach(input => {
                const fieldName = input.name;
                if (this.editingRecord && this.editingRecord[fieldName] !== undefined) {
                    input.value = this.editingRecord[fieldName] || '';
                }
            });
            
            document.getElementById('modalTitle').textContent = 'Edit Record';
        });
    }
    
    async deleteRecord(index) {
        if (!confirm('Are you sure you want to delete this record?')) return;
        
        const record = this.tableData[index];
        const primaryKey = this.getPrimaryKey(record);
        
        if (!primaryKey) {
            this.showToast('Cannot delete: No primary key found', 'error');
            return;
        }
        
        this.showLoading(true);
        
        try {
            const response = await fetch(`${this.apiUrl}/admin/table/${this.currentTable}/record`, {
                method: 'DELETE',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${localStorage.getItem('adminToken')}`
                },
                body: JSON.stringify({ primaryKey })
            });
            
            const data = await response.json();
            
            if (response.ok) {
                this.showToast('Record deleted successfully', 'success');
                this.loadTableData();
            } else {
                this.showToast(data.error || 'Failed to delete record', 'error');
            }
        } catch (error) {
            console.error('Error deleting record:', error);
            this.showToast('Network error', 'error');
        } finally {
            this.showLoading(false);
        }
    }
    
    showRecordModal(title, columns) {
        document.getElementById('modalTitle').textContent = title;
        
        const formFields = document.getElementById('formFields');
        formFields.innerHTML = '';
        
        columns.forEach(column => {
            const fieldGroup = document.createElement('div');
            fieldGroup.className = 'form-group';
            
            const label = document.createElement('label');
            label.textContent = `${column.column_name} ${column.is_nullable === 'NO' ? '*' : ''}`;
            label.setAttribute('for', column.column_name);
            
            let input;
            
            // Determine input type based on data type
            if (column.data_type.includes('text')) {
                input = document.createElement('textarea');
                input.rows = 3;
            } else if (column.data_type.includes('date')) {
                input = document.createElement('input');
                input.type = 'date';
            } else if (column.data_type.includes('time')) {
                input = document.createElement('input');
                input.type = 'time';
            } else if (column.data_type.includes('int')) {
                input = document.createElement('input');
                input.type = 'number';
            } else if (column.data_type.includes('decimal')) {
                input = document.createElement('input');
                input.type = 'number';
                input.step = '0.01';
            } else if (column.data_type.includes('enum')) {
                input = document.createElement('select');
                // You might want to fetch enum values from the schema
                const option = document.createElement('option');
                option.value = '';
                option.textContent = '-- Select --';
                input.appendChild(option);
            } else {
                input = document.createElement('input');
                input.type = 'text';
            }
            
            input.name = column.column_name;
            input.id = column.column_name;
            input.required = column.is_nullable === 'NO' && !column.extra.includes('auto_increment');
            
            if (column.extra.includes('auto_increment')) {
                input.disabled = true;
                input.placeholder = 'Auto-generated';
            }
            
            fieldGroup.appendChild(label);
            fieldGroup.appendChild(input);
            formFields.appendChild(fieldGroup);
        });
        
        this.showModal('recordModal');
    }
    
    async handleFormSubmit(e) {
        e.preventDefault();
        
        const formData = new FormData(e.target);
        const recordData = {};
        
        for (let [key, value] of formData.entries()) {
            recordData[key] = value || null;
        }
        
        this.showLoading(true);
        
        try {
            const url = `${this.apiUrl}/admin/table/${this.currentTable}/record`;
            const method = this.editingRecord ? 'PUT' : 'POST';
            
            if (this.editingRecord) {
                recordData.primaryKey = this.getPrimaryKey(this.editingRecord);
            }
            
            const response = await fetch(url, {
                method,
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${localStorage.getItem('adminToken')}`
                },
                body: JSON.stringify(recordData)
            });
            
            const data = await response.json();
            
            if (response.ok) {
                this.showToast(
                    this.editingRecord ? 'Record updated successfully' : 'Record created successfully',
                    'success'
                );
                this.closeModal();
                this.loadTableData();
            } else {
                this.showToast(data.error || 'Failed to save record', 'error');
            }
        } catch (error) {
            console.error('Error saving record:', error);
            this.showToast('Network error', 'error');
        } finally {
            this.showLoading(false);
        }
    }
    
    getPrimaryKey(record) {
       //console.log('Getting primary key for record:', record);
        
        // Use the table columns information to find the primary key
        if (this.tableColumns) {
            for (let column of this.tableColumns) {
                if (column.column_key === 'PRI' && record[column.column_name] !== undefined && record[column.column_name] !== null && record[column.column_name] !== '') {
                    //console.log(`Found primary key from schema: ${column.column_name} = ${record[column.column_name]}`);
                    return { [column.column_name]: record[column.column_name] };
                }
            }
        }
        
        // Fallback to common primary key field names
        const primaryKeyFields = ['id', 'users_id', 'tournament_id', 'uscf_id', 'instructor_id', 'booking_id'];
        
        for (let field of primaryKeyFields) {
            if (record[field] !== undefined && record[field] !== null && record[field] !== '') {
                //console.log(`Found primary key from fallback: ${field} = ${record[field]}`);
                return { [field]: record[field] };
            }
        }
        
        //console.log('No valid primary key found in record');
        return null;
    }
    
    toggleAllRows(checkbox) {
        const checkboxes = document.querySelectorAll('#tableBody input[type="checkbox"]');
        checkboxes.forEach(cb => {
            cb.checked = checkbox.checked;
            const row = cb.closest('tr');
            if (cb.checked) {
                row.classList.add('selected-row');
            } else {
                row.classList.remove('selected-row');
            }
        });
    }
    
    toggleRow(checkbox) {
        // Highlight/unhighlight the row
        const row = checkbox.closest('tr');
        if (checkbox.checked) {
            row.classList.add('selected-row');
        } else {
            row.classList.remove('selected-row');
        }
        
        // Update the "select all" checkbox state
        const allCheckboxes = document.querySelectorAll('#tableBody input[type="checkbox"]');
        const checkedBoxes = document.querySelectorAll('#tableBody input[type="checkbox"]:checked');
        const selectAllCheckbox = document.querySelector('#tableHead input[type="checkbox"]');
        
        if (selectAllCheckbox) {
            selectAllCheckbox.indeterminate = checkedBoxes.length > 0 && checkedBoxes.length < allCheckboxes.length;
            selectAllCheckbox.checked = checkedBoxes.length === allCheckboxes.length;
        }
    }
    
    handleGlobalSearch(e) {
        const searchTerm = e.target.value.toLowerCase();
        const tableLinks = document.querySelectorAll('.tables-list a');
        
        tableLinks.forEach(link => {
            const tableName = link.getAttribute('data-table').toLowerCase();
            const listItem = link.parentElement;
            
            if (tableName.includes(searchTerm)) {
                listItem.style.display = '';
            } else {
                listItem.style.display = 'none';
            }
        });
    }
    
    handleTableSearch(e) {
        // Debounce the search
        clearTimeout(this.searchTimeout);
        this.searchTimeout = setTimeout(() => {
            this.currentPage = 1;
            this.loadTableData();
        }, 300);
    }
    
    async updateStats() {
        try {
            const response = await fetch(`${this.apiUrl}/admin/stats`, {
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('adminToken')}`
                }
            });
            
            const data = await response.json();
            
            if (response.ok) {
                document.getElementById('totalTables').textContent = data.totalTables || 0;
                document.getElementById('totalUsers').textContent = data.totalUsers || 0;
                document.getElementById('totalTournaments').textContent = data.totalTournaments || 0;
            }
        } catch (error) {
            console.error('Error loading stats:', error);
        }
    }
    
    async exportTable() {
        if (!this.currentTable) return;
        
        try {
            const response = await fetch(`${this.apiUrl}/admin/table/${this.currentTable}/export`, {
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('adminToken')}`
                }
            });
            
            if (response.ok) {
                const blob = await response.blob();
                const url = window.URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `${this.currentTable}.csv`;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                window.URL.revokeObjectURL(url);
                
                this.showToast('Export completed', 'success');
            } else {
                this.showToast('Export failed', 'error');
            }
        } catch (error) {
            console.error('Error exporting:', error);
            this.showToast('Export error', 'error');
        }
    }
    
    refreshCurrentTable() {
        if (this.currentTable) {
            this.loadTableData();
            this.showToast('Table refreshed', 'info');
        }
    }
    
    handleKeyboardShortcuts(e) {
        // Ctrl/Cmd + R: Refresh
        if ((e.ctrlKey || e.metaKey) && e.key === 'r' && this.currentTable) {
            e.preventDefault();
            this.refreshCurrentTable();
        }
        
        // Escape: Close modal
        if (e.key === 'Escape') {
            this.closeModal();
        }
        
        // Ctrl/Cmd + N: New record
        if ((e.ctrlKey || e.metaKey) && e.key === 'n' && this.currentTable) {
            e.preventDefault();
            this.addNewRecord();
        }
    }
    
    handleOutsideClick(e) {
        // Close user dropdown
        const userDropdown = document.getElementById('userDropdown');
        const userBtn = document.querySelector('.user-btn');
        
        if (userDropdown && !userDropdown.contains(e.target) && !userBtn.contains(e.target)) {
            userDropdown.classList.remove('show');
        }
    }
    
    showModal(modalId) {
        const modal = document.getElementById(modalId);
        if (modal) {
            modal.classList.add('show');
            document.body.style.overflow = 'hidden';
        }
    }
    
    closeModal() {
        const modals = document.querySelectorAll('.modal');
        modals.forEach(modal => {
            modal.classList.remove('show');
        });
        document.body.style.overflow = '';
        this.editingRecord = null;
    }
    
    showLogin() {
        document.getElementById('loginPage').classList.remove('hidden');
        document.getElementById('dashboard').classList.add('hidden');
    }
    
    showDashboard() {
        document.getElementById('loginPage').classList.add('hidden');
        document.getElementById('dashboard').classList.remove('hidden');
        
        const storedUser = localStorage.getItem('adminUser');
        if (storedUser) {
            this.currentUser = JSON.parse(storedUser);
            document.getElementById('currentUser').textContent = this.currentUser.name || 'Admin';
        }
    }
    
    showLoading(show) {
        const overlay = document.getElementById('loadingOverlay');
        if (overlay) {
            if (show) {
                overlay.classList.remove('hidden');
            } else {
                overlay.classList.add('hidden');
            }
        }
    }
    
    showError(message) {
        const errorElement = document.getElementById('loginError');
        if (errorElement) {
            errorElement.textContent = message;
            errorElement.classList.add('show');
            
            setTimeout(() => {
                errorElement.classList.remove('show');
            }, 5000);
        }
    }
    
    showToast(message, type = 'info') {
        const container = document.getElementById('toastContainer');
        if (!container) return;
        
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        toast.innerHTML = `
            <i class="fas fa-${this.getToastIcon(type)}"></i>
            <span>${message}</span>
        `;
        
        container.appendChild(toast);
        
        setTimeout(() => {
            toast.style.animation = 'slideOut 0.3s ease-out forwards';
            setTimeout(() => {
                if (container.contains(toast)) {
                    container.removeChild(toast);
                }
            }, 300);
        }, 3000);
        
        // Add slideOut animation
        if (!document.querySelector('#toastStyles')) {
            const style = document.createElement('style');
            style.id = 'toastStyles';
            style.textContent = `
                @keyframes slideOut {
                    to {
                        transform: translateX(100%);
                        opacity: 0;
                    }
                }
            `;
            document.head.appendChild(style);
        }
    }
    
    getToastIcon(type) {
        const icons = {
            success: 'check-circle',
            error: 'exclamation-circle',
            warning: 'exclamation-triangle',
            info: 'info-circle'
        };
        return icons[type] || 'info-circle';
    }
    
    logout() {
        localStorage.removeItem('adminToken');
        localStorage.removeItem('adminUser');
        this.currentUser = null;
        this.currentTable = null;
        this.showLogin();
        this.showToast('Logged out successfully', 'info');
    }
}

// Global functions for HTML onclick handlers
function togglePassword() {
    const passwordInput = document.getElementById('password');
    const toggleBtn = document.querySelector('.password-toggle i');
    
    if (passwordInput.type === 'password') {
        passwordInput.type = 'text';
        toggleBtn.className = 'fas fa-eye-slash';
    } else {
        passwordInput.type = 'password';
        toggleBtn.className = 'fas fa-eye';
    }
}

function toggleSidebar() {
    const sidebar = document.querySelector('.sidebar');
    sidebar.classList.toggle('show');
}

function toggleUserMenu() {
    const dropdown = document.getElementById('userDropdown');
    dropdown.classList.toggle('show');
}

function refreshCurrentTable() {
    dashboard.refreshCurrentTable();
}

function exportData() {
    dashboard.exportTable();
}

function showSettings() {
    dashboard.showToast('Settings feature coming soon!', 'info');
}

function addNewRecord() {
    dashboard.addNewRecord();
}

function bulkActions() {
    dashboard.showToast('Bulk actions feature coming soon!', 'info');
}

function exportTable() {
    dashboard.exportTable();
}

function previousPage() {
    dashboard.previousPage();
}

function nextPage() {
    dashboard.nextPage();
}

function closeModal() {
    dashboard.closeModal();
}

function saveRecord() {
    const form = document.getElementById('recordForm');
    if (form) {
        form.dispatchEvent(new Event('submit'));
    }
}

function logout() {
    dashboard.logout();
}

// Initialize dashboard when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    window.dashboard = new AdminDashboard();
});