const CONFIG = {
    SUBJECTS: ['ENGLISH', 'URDU', 'MATH', 'ISLAMIAT', 'SOCIAL STUDIES', 'SCIENCE', 'COMPUTER', 'SUMMER PACK'],
    GRADE_SCALE: [
        { min: 80, grade: 'A+', remarks: 'Outstanding' },
        { min: 70, grade: 'A', remarks: 'Excellent' },
        { min: 60, grade: 'B', remarks: 'Very Good' },
        { min: 50, grade: 'C', remarks: 'Good' },
        { min: 40, grade: 'D', remarks: 'Satisfactory' },
        { min: 33, grade: 'E', remarks: 'Needs Improvement' },
        { min: 0, grade: 'F', remarks: 'Failed' }
    ]
};

const MainApp = {
    init() {
        this.bindNav();
        this.loadDashboard();
        this.initTheme();
        
        // Modal logic
        document.querySelectorAll('.close-modal').forEach(btn => btn.addEventListener('click', () => this.closeStudentModal()));
        document.getElementById('student-form').addEventListener('submit', (e) => this.saveStudent(e));
        document.getElementById('stu-class').addEventListener('change', (e) => {
            if(!document.getElementById('student-id').value) {
                this.populateDefaultSubjects(e.target.value);
            }
        });
        
        // Result logic
        document.getElementById('btn-search-roll').addEventListener('click', () => this.searchStudent());
        document.getElementById('result-roll-search').addEventListener('keypress', (e) => { if(e.key === 'Enter') this.searchStudent(); });
        document.getElementById('subjects-grid').addEventListener('input', () => this.calculateMarks());
        document.getElementById('marks-form').addEventListener('submit', (e) => this.saveResult(e));
        if (document.getElementById('settings-form')) {
            document.getElementById('settings-form').addEventListener('submit', (e) => this.saveSettings(e));
        }
    },

    bindNav() {
        document.querySelectorAll('.sidebar-menu li[data-target]').forEach(li => {
            li.addEventListener('click', (e) => {
                document.querySelectorAll('.sidebar-menu li').forEach(el => el.classList.remove('active'));
                li.classList.add('active');
                
                const target = li.getAttribute('data-target');
                document.querySelectorAll('.view-section').forEach(sec => {
                    sec.classList.remove('active');
                    sec.classList.add('hidden');
                });
                const view = document.getElementById(target);
                view.classList.remove('hidden');
                view.classList.add('active');
                
                if (target === 'dashboard-view') this.loadDashboard();
                if (target === 'students-view') this.loadStudents();
                if (target === 'results-view') this.initResultForm();
                if (target === 'issued-view') this.loadIssuedResults();
                if (target === 'security-view') this.loadSecurityLogs();
                if (target === 'settings-view') this.loadSettings();
                if (target === 'scanner-view') this.startScanner();
                else this.stopScanner();
            });
        });
        
        document.getElementById('theme-toggle').addEventListener('click', () => {
            document.body.classList.toggle('dark-mode');
            const isDark = document.body.classList.contains('dark-mode');
            localStorage.setItem('theme', isDark ? 'dark' : 'light');
            this.loadDashboard(); // redraw chart
        });
        
        // Global search
        const globalSearch = document.getElementById('global-search');
        if(globalSearch) {
            globalSearch.addEventListener('input', (e) => {
                this.handleGlobalSearch(e.target.value.toLowerCase());
            });
        }
    },

    handleGlobalSearch(query) {
        if (document.getElementById('students-view').classList.contains('active')) {
            const rows = document.querySelectorAll('#students-table tbody tr');
            rows.forEach(row => {
                row.style.display = row.innerText.toLowerCase().includes(query) ? '' : 'none';
            });
        } else if (document.getElementById('issued-view').classList.contains('active')) {
            const rows = document.querySelectorAll('#issued-results-table tbody tr');
            rows.forEach(row => {
                row.style.display = row.innerText.toLowerCase().includes(query) ? '' : 'none';
            });
        } else if (document.getElementById('results-view').classList.contains('active')) {
            document.getElementById('result-roll-search').value = query;
        }
    },

    initTheme() {
        if(localStorage.getItem('theme') === 'dark') {
            document.body.classList.add('dark-mode');
        }
    },

    async loadDashboard() {
        const res = await fetch('/api/stats');
        const data = await res.json();
        
        document.getElementById('stat-students').innerText = data.total_students;
        document.getElementById('stat-issued').innerText = data.total_issued;
        document.getElementById('stat-pending').innerText = data.pending;
        
        const list = document.getElementById('activity-list');
        list.innerHTML = data.activities.map(a => `<li style="padding:10px 0; border-bottom:1px solid var(--glass-border)"><span style="font-size:0.8rem; color:var(--text-muted)">${a.time}</span> <br> ${a.desc}</li>`).join('');
        
        this.renderChart(data.total_issued, data.pending);
    },

    renderChart(issued, pending) {
        const ctx = document.getElementById('performanceChart');
        if (!ctx) return;
        if (window.perfChart) window.perfChart.destroy();

        window.perfChart = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: ['Results Issued', 'Pending'],
                datasets: [{
                    label: 'Count',
                    data: [issued || 0, pending || 0],
                    backgroundColor: ['rgba(16, 185, 129, 0.7)', 'rgba(245, 158, 11, 0.7)']
                }]
            },
            options: { responsive: true, maintainAspectRatio: false }
        });
    },

    // --- STUDENT MANAGEMENT ---
    async loadStudents() {
        const res = await fetch('/api/students');
        const students = await res.json();
        const tbody = document.querySelector('#students-table tbody');
        
        if (students.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6">No students found.</td></tr>';
            return;
        }
        
        tbody.innerHTML = students.map(s => `
            <tr>
                <td>${s.roll_no}</td>
                <td><strong>${s.name}</strong></td>
                <td>Class ${s.class_name}</td>
                <td>${s.father_name}</td>
                <td>${s.session}</td>
                <td>
                    <button class="icon-btn" onclick='MainApp.openStudentModal(${JSON.stringify(s).replace(/'/g, "&#39;")})'><i class='bx bx-edit'></i></button>
                    <button class="icon-btn" style="color:var(--danger)" onclick='MainApp.deleteStudent(${s.id})'><i class='bx bx-trash'></i></button>
                </td>
            </tr>
        `).join('');
    },

    openStudentModal(student = null) {
        document.getElementById('student-modal').classList.remove('hidden');
        const container = document.getElementById('custom-subjects-container');
        if (student) {
            document.getElementById('modal-title').innerText = 'Edit Student';
            document.getElementById('student-id').value = student.id;
            document.getElementById('stu-name').value = student.name;
            document.getElementById('stu-roll').value = student.roll_no;
            document.getElementById('stu-reg').value = student.reg_no;
            document.getElementById('stu-class').value = student.class_name;
            document.getElementById('stu-father').value = student.father_name;
            document.getElementById('stu-phone').value = student.phone || '';
            document.getElementById('stu-campus').value = student.campus_id;
            
            container.innerHTML = '';
            if (student.subjects_data) {
                const subs = JSON.parse(student.subjects_data);
                subs.forEach(s => this.addSubjectRow(s.name, s.max));
            } else {
                this.populateDefaultSubjects(student.class_name);
            }
        } else {
            document.getElementById('modal-title').innerText = 'Add Student';
            document.getElementById('student-form').reset();
            document.getElementById('student-id').value = '';
            document.getElementById('stu-class').value = "1";
            this.populateDefaultSubjects("1");
        }
    },

    addSubjectRow(name = '', max = 50) {
        const container = document.getElementById('custom-subjects-container');
        const row = document.createElement('div');
        row.className = 'subject-row';
        row.style.display = 'flex';
        row.style.gap = '10px';
        row.innerHTML = `
            <input type="text" class="sub-name form-control" placeholder="Subject Name" value="${name}" required style="flex-grow: 1; padding: 8px; border-radius: 6px; border: 1px solid var(--glass-border); background: var(--bg-color); color: var(--text-color);">
            <input type="number" class="sub-max form-control" placeholder="Max" value="${max}" required style="width: 80px; padding: 8px; border-radius: 6px; border: 1px solid var(--glass-border); background: var(--bg-color); color: var(--text-color);">
            <button type="button" class="btn-secondary" style="background:var(--danger); color:white; padding: 0 10px; border-radius: 6px;" onclick="this.parentElement.remove()"><i class='bx bx-trash'></i></button>
        `;
        container.appendChild(row);
    },

    populateDefaultSubjects(className) {
        const container = document.getElementById('custom-subjects-container');
        container.innerHTML = '';
        const isHighSchool = ['9', '10'].includes(className);
        
        if (isHighSchool) {
            this.addSubjectRow('ENGLISH', 75);
            this.addSubjectRow('URDU', 75);
            this.addSubjectRow('MATH', 75);
            this.addSubjectRow('ISLAMIAT', 50);
            this.addSubjectRow('PAK STUDIES', 50);
            this.addSubjectRow('PHYSICS', 60);
            this.addSubjectRow('CHEMISTRY', 60);
            this.addSubjectRow('COMPUTER', 50);
        } else {
            this.addSubjectRow('ENGLISH', 50);
            this.addSubjectRow('URDU', 50);
            this.addSubjectRow('MATH', 50);
            this.addSubjectRow('ISLAMIAT', 50);
            this.addSubjectRow('SOCIAL STUDIES', 50);
            this.addSubjectRow('SCIENCE', 50);
            this.addSubjectRow('COMPUTER', 50);
            this.addSubjectRow('SUMMER PACK', 50);
        }
    },

    closeStudentModal() {
        document.getElementById('student-modal').classList.add('hidden');
    },

    async saveStudent(e) {
        e.preventDefault();
        
        let base64Photo = null;
        const photoInput = document.getElementById('stu-photo');
        if (photoInput.files && photoInput.files[0]) {
            base64Photo = await new Promise((resolve) => {
                const reader = new FileReader();
                reader.onload = (e) => {
                    const img = new Image();
                    img.onload = () => {
                        const canvas = document.createElement('canvas');
                        const MAX_WIDTH = 400;
                        const MAX_HEIGHT = 400;
                        let width = img.width;
                        let height = img.height;
                        
                        if (width > height) {
                            if (width > MAX_WIDTH) {
                                height *= MAX_WIDTH / width;
                                width = MAX_WIDTH;
                            }
                        } else {
                            if (height > MAX_HEIGHT) {
                                width *= MAX_HEIGHT / height;
                                height = MAX_HEIGHT;
                            }
                        }
                        canvas.width = width;
                        canvas.height = height;
                        const ctx = canvas.getContext('2d');
                        ctx.drawImage(img, 0, 0, width, height);
                        resolve(canvas.toDataURL('image/jpeg', 0.8)); // Compress and resize
                    };
                    img.src = e.target.result;
                };
                reader.readAsDataURL(photoInput.files[0]);
            });
        }
        
        const subjectsData = [];
        document.querySelectorAll('.subject-row').forEach(row => {
            const name = row.querySelector('.sub-name').value;
            const max = parseInt(row.querySelector('.sub-max').value);
            if(name && max) subjectsData.push({name, max});
        });

        const id = document.getElementById('student-id').value;
        const data = {
            id: id ? parseInt(id) : null,
            name: document.getElementById('stu-name').value,
            roll_no: document.getElementById('stu-roll').value,
            reg_no: document.getElementById('stu-reg').value,
            class_name: document.getElementById('stu-class').value,
            father_name: document.getElementById('stu-father').value,
            phone: document.getElementById('stu-phone').value,
            campus_id: document.getElementById('stu-campus').value,
            photo: base64Photo,
            subjects_data: JSON.stringify(subjectsData)
        };

        const res = await fetch('/api/students', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify(data)
        });
        
        const result = await res.json();
        if (result.success) {
            Swal.fire('Success', 'Student saved!', 'success');
            this.closeStudentModal();
            this.loadStudents();
        } else {
            Swal.fire('Error', result.error, 'error');
        }
    },
    
    async deleteStudent(id) {
        if(confirm("Delete student?")) {
            await fetch(`/api/students/${id}`, {method:'DELETE'});
            this.loadStudents();
        }
    },

    // --- RESULT MANAGEMENT ---
    initResultForm() {
        // Will be generated dynamically when student is searched
        const grid = document.getElementById('subjects-grid');
        grid.innerHTML = '<p style="color:var(--text-muted); grid-column: 1/-1;">Search a student to enter marks.</p>';
    },

    async searchStudent() {
        const roll = document.getElementById('result-roll-search').value;
        if(!roll) return;
        
        const res = await fetch(`/api/student_by_roll/${roll}`);
        if(res.ok) {
            this.currentStudent = await res.json();
            
            if(this.currentStudent.has_result) {
                Swal.fire({
                    title: 'Result Already Issued',
                    text: "A result already exists for this student. Do you want to view it?",
                    icon: 'info',
                    showCancelButton: true,
                    confirmButtonText: 'Yes, view it',
                    cancelButtonText: 'No, update it'
                }).then((res) => {
                    if (res.isConfirmed) {
                        document.querySelector('[data-target="issued-view"]').click();
                        document.getElementById('result-roll-search').value = '';
                        setTimeout(() => this.printExisting(this.currentStudent.id), 500);
                        return;
                    } else {
                        this.showMarksEntryPanel();
                    }
                });
            } else {
                this.showMarksEntryPanel();
            }
        } else {
            Swal.fire('Error', 'Student not found', 'error');
        }
    },

    showMarksEntryPanel() {
        document.getElementById('student-preview').innerHTML = `
            <div><strong>${this.currentStudent.name}</strong> <br> Class ${this.currentStudent.class_name}</div>
        `;
        document.getElementById('student-preview').classList.remove('hidden');
        document.getElementById('marks-entry-panel').classList.remove('hidden');
        
        let subjects = [];
        if (this.currentStudent.subjects_data) {
            subjects = JSON.parse(this.currentStudent.subjects_data);
        } else {
            const defaultMax = ['1','2','3','4','5','6','7','8'].includes(this.currentStudent.class_name) ? 50 : 75;
            subjects = CONFIG.SUBJECTS.map(s => ({name: s, max: defaultMax}));
        }
        
        const grid = document.getElementById('subjects-grid');
        grid.style.display = 'block';
        
        let tableHTML = `
            <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px; text-align: center; border: 2px solid var(--glass-border);">
                <thead>
                    <tr>
                        <th style="padding: 10px; background: #3b5998; color: white; border: 1px solid var(--glass-border); width: 10%;">Sr.No</th>
                        <th style="padding: 10px; background: #3b5998; color: white; border: 1px solid var(--glass-border); width: 40%; text-align: left;">Subject</th>
                        <th style="padding: 10px; background: #3b5998; color: white; border: 1px solid var(--glass-border); width: 20%;">Max Marks</th>
                        <th style="padding: 10px; background: #3b5998; color: white; border: 1px solid var(--glass-border); width: 30%;">Obt Marks</th>
                    </tr>
                </thead>
                <tbody>
        `;
        
        subjects.forEach((subObj, index) => {
            tableHTML += `
                <tr>
                    <td style="padding: 10px; border: 1px solid var(--glass-border); font-weight: bold;">${index + 1}</td>
                    <td style="padding: 10px; border: 1px solid var(--glass-border); text-align: left; font-weight: 500;">${subObj.name}</td>
                    <td style="padding: 10px; border: 1px solid var(--glass-border);">${subObj.max}</td>
                    <td style="padding: 10px; border: 1px solid var(--glass-border);">
                        <input type="number" name="${subObj.name}" data-max="${subObj.max}" class="sub-mark" min="0" max="${subObj.max}" required style="width: 100%; max-width: 150px; text-align: center; padding: 8px; border-radius: 6px; border: 1px solid var(--glass-border); background: var(--bg-color); color: var(--text-color); font-size: 16px;">
                    </td>
                </tr>
            `;
        });
        
        tableHTML += `</tbody></table>`;
        grid.innerHTML = tableHTML;
        
        document.getElementById('marks-form').reset();
        this.calculateMarks();
    },

    calculateMarks() {
        const inputs = document.querySelectorAll('.sub-mark');
        if(inputs.length === 0) return null;
        let obtained = 0, total = 0, failed = false;
        const marksData = {};
        
        inputs.forEach(inp => {
            if (inp.value) {
                const val = parseFloat(inp.value);
                const maxMarks = parseFloat(inp.getAttribute('data-max'));
                obtained += val;
                total += maxMarks;
                marksData[inp.name] = val;
                if(val < (maxMarks * 0.33)) failed = true; // 33% passing criterion
            }
        });
        
        if (total === 0) return null;
        
        const perc = ((obtained/total)*100).toFixed(2);
        let gradeObj = {grade: 'F', remarks: 'Failed'};
        for (let g of CONFIG.GRADE_SCALE) {
            if (perc >= g.min) { gradeObj = g; break; }
        }
        if(failed) gradeObj = {grade: 'F', remarks: 'Failed subject(s)'};
        
        document.getElementById('summary-total').innerText = total;
        document.getElementById('summary-obtained').innerText = obtained;
        document.getElementById('summary-percentage').innerText = perc + '%';
        document.getElementById('summary-grade').innerText = gradeObj.grade;
        
        const termSelect = document.getElementById('result-term');
        const selectedTerm = termSelect ? termSelect.value : 'Final Term';
        
        return {
            student_id: this.currentStudent.id,
            total_marks: total,
            obtained_marks: obtained,
            percentage: parseFloat(perc),
            grade: gradeObj.grade,
            remarks: gradeObj.remarks,
            status: failed ? 'FAIL' : 'PASS',
            marks_data: JSON.stringify(marksData),
            term: selectedTerm
        };
    },

    async saveResult(e) {
        e.preventDefault();
        const data = this.calculateMarks();
        if(!data) return;
        
        const res = await fetch('/api/results', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify(data)
        });
        
        if(res.ok) {
            this.generatePDF(this.currentStudent, data);
            Swal.fire('Success', 'Result Published!', 'success');
            document.getElementById('marks-entry-panel').classList.add('hidden');
            document.getElementById('student-preview').classList.add('hidden');
            document.getElementById('result-roll-search').value = '';
        }
    },

    async loadIssuedResults() {
        const res = await fetch('/api/results');
        this.allResults = await res.json();
        this.filterIssuedResults(); // Call filter function which handles rendering
    },
    
    filterIssuedResults() {
        const classFilter = document.getElementById('filter-class').value;
        const termFilter = document.getElementById('filter-term').value;
        const dateFilter = document.getElementById('filter-date').value;
        
        let filtered = this.allResults || [];
        
        if(classFilter) {
            filtered = filtered.filter(r => r.class_name == classFilter);
        }
        if(termFilter) {
            filtered = filtered.filter(r => r.term == termFilter);
        }
        if(dateFilter) {
            filtered = filtered.filter(r => r.issued_date == dateFilter);
        }
        
        const tbody = document.querySelector('#issued-results-table tbody');
        
        if(filtered.length === 0) {
            tbody.innerHTML = '<tr><td colspan="9" style="text-align:center;">No results found.</td></tr>';
            return;
        }
        
        tbody.innerHTML = filtered.map(r => `
            <tr>
                <td><input type="checkbox" class="result-checkbox" value="${r.student_id}"></td>
                <td>${r.roll_no}</td>
                <td>${r.name}</td>
                <td>Class ${r.class_name}</td>
                <td>${r.term || 'Final Term'}</td>
                <td>${r.issued_date}</td>
                <td>${r.percentage}%</td>
                <td>#${r.position}</td>
                <td style="display: flex; gap: 5px;">
                    <button class="btn-primary" onclick="window.MainApp.printExisting(${r.student_id})">Print</button>
                    <button class="btn-secondary" style="background:#25D366; color:white;" onclick="window.MainApp.sendWhatsApp('${r.roll_no}', '${r.phone || ''}', '${r.name.replace(/'/g, "\\'")}')"><i class='bx bxl-whatsapp'></i></button>
                </td>
            </tr>
        `).join('');
    },
    
    sendWhatsApp(roll_no, phone, name) {
        if (!phone) {
            Swal.fire('Error', 'No phone number saved for this student.', 'error');
            return;
        }
        // Clean phone number (remove spaces, etc)
        const cleanPhone = phone.replace(/[^0-9+]/g, '');
        const url = window.location.origin + "/result/" + roll_no;
        const text = `Dear Parent,\n\n${name}'s result has been published by Executive Grammar School.\n\nYou can view and verify the computerized result card by clicking this link: ${url}`;
        const encodedText = encodeURIComponent(text);
        window.open(`https://wa.me/${cleanPhone}?text=${encodedText}`, '_blank');
    },
    
    toggleSelectAllResults(source) {
        const checkboxes = document.querySelectorAll('.result-checkbox');
        checkboxes.forEach(cb => cb.checked = source.checked);
    },
    
    async printSelectedResults() {
        const checkboxes = document.querySelectorAll('.result-checkbox:checked');
        if(checkboxes.length === 0) {
            Swal.fire('Info', 'Please select at least one result to print.', 'info');
            return;
        }
        
        Swal.fire({
            title: 'Generating PDF...',
            text: 'Please wait while we combine the selected result cards.',
            allowOutsideClick: false,
            didOpen: () => {
                Swal.showLoading();
            }
        });
        
        const container = document.getElementById('result-template-container');
        const printArea = document.getElementById('result-print-area');
        printArea.innerHTML = ''; // Clear previous
        
        const wrapper = document.createElement('div');
        
        for(let i=0; i < checkboxes.length; i++) {
            const cb = checkboxes[i];
            const studentId = parseInt(cb.value);
            const result = this.allResults.find(r => r.student_id === studentId);
            
            if(result) {
                const student = {
                    name: result.name, roll_no: result.roll_no, class_name: result.class_name,
                    reg_no: result.reg_no, session_year: result.session_year, father_name: result.father_name,
                    campus_id: result.campus_id, photo: result.photo, subjects_data: result.subjects_data
                };
                
                const htmlStr = this.getResultCardHTML(student, result);
                const pageDiv = document.createElement('div');
                pageDiv.innerHTML = htmlStr;
                
                // Add page break after all except the last card
                if (i < checkboxes.length - 1) {
                    pageDiv.style.pageBreakAfter = 'always';
                }
                
                wrapper.appendChild(pageDiv);
            }
        }
        
        printArea.appendChild(wrapper);
        container.style.display = 'block';
        
        // Generate QR codes
        const qrBoxes = printArea.querySelectorAll('.qr-code-box');
        qrBoxes.forEach(box => {
            const rollNo = box.getAttribute('data-roll');
            const verificationUrl = window.location.origin + "/result/" + rollNo;
            new QRCode(box, {
                text: verificationUrl,
                width: 100,
                height: 100
            });
        });

        setTimeout(() => {
            html2pdf().from(wrapper).set({
                filename: `Batch_Results.pdf`,
                margin: 0,
                image: { type: 'jpeg', quality: 1.0 },
                html2canvas: { scale: 2, useCORS: true },
                jsPDF: { unit: 'px', format: [800, 1100], orientation: 'portrait' }
            }).save().then(() => {
                container.style.display = 'none';
                Swal.close();
                Swal.fire('Success', 'PDF generated successfully!', 'success');
            });
        }, 1000); // Wait for QR codes to render
    },

    async printExisting(studentId) {
        // Find result and student in memory, normally fetch from api
        const res = await fetch('/api/results');
        const results = await res.json();
        const result = results.find(r => r.student_id === studentId);
        
        if(result) {
            this.generatePDF({name: result.name, roll_no: result.roll_no, class_name: result.class_name}, result);
        }
    },
    
    generatePDF(student, result) {
        const printArea = document.getElementById('result-print-area');
        const container = document.getElementById('result-template-container');
        
        printArea.innerHTML = this.getResultCardHTML(student, result);
        container.style.display = 'block';
        
        // Generate QR Code
        const qrContainer = printArea.querySelector('.qr-code-box');
        qrContainer.innerHTML = ''; // Clear previous QR code
        const verificationUrl = window.location.origin + "/result/" + student.roll_no;
        new QRCode(qrContainer, {
            text: verificationUrl,
            width: 100,
            height: 100
        });

        setTimeout(() => {
            html2pdf().from(printArea.firstElementChild).set({
                filename: `${student.roll_no}_Result.pdf`,
                margin: 0,
                image: { type: 'jpeg', quality: 1.0 },
                html2canvas: { scale: 2, useCORS: true },
                jsPDF: { unit: 'px', format: [800, 1100], orientation: 'portrait' }
            }).save().then(() => {
                container.style.display = 'none';
            });
        }, 500); // Wait for QR code to render
    },

    getResultCardHTML(student, result) {
        const marksData = typeof result.marks_data === 'string' ? JSON.parse(result.marks_data) : result.marks_data;
        
        let studentSubjects = [];
        if (student.subjects_data) {
            studentSubjects = typeof student.subjects_data === 'string' ? JSON.parse(student.subjects_data) : student.subjects_data;
        } else {
            const defaultMax = ['1','2','3','4','5','6','7','8'].includes(student.class_name) ? 50 : 75;
            studentSubjects = CONFIG.SUBJECTS.map(s => ({name: s, max: defaultMax}));
        }
        
        let marksHTML = '';
        let count = 1;
        Object.keys(marksData).forEach(s => {
            const subDef = studentSubjects.find(x => x.name === s);
            const subMax = subDef ? subDef.max : 100;
            marksHTML += `
                <tr>
                    <td style="border: 1px solid #333; padding: 8px;">${count}</td>
                    <td style="border: 1px solid #333; padding: 8px; text-align: left; padding-left: 15px;">${s}</td>
                    <td style="border: 1px solid #333; padding: 8px;">${subMax}</td>
                    <td style="border: 1px solid #333; padding: 8px;">${marksData[s]}</td>
                    <td style="border: 1px solid #333; padding: 8px;">${((marksData[s] / subMax) * 100).toFixed(1)}%</td>
                </tr>
            `;
            count++;
        });
        
        return `
            <div style="width: 800px; padding: 40px; background: #fff; font-family: 'Roboto', sans-serif; color: #000; position: relative;">
                <div style="text-align: center; color: #2a5298; margin-bottom: 30px;">
                    <h1 style="font-size: 28px; margin: 0; text-transform: uppercase;">EXECUTIVE GRAMMAR SCHOOL</h1>
                    <h2 style="font-size: 20px; margin: 5px 0; color: #333;">Gojra Campus</h2>
                    <h3 style="font-size: 16px; margin: 5px 0; color: #555;">Computerized Result Card</h3>
                </div>
                
                <div class="qr-code-box" data-roll="${student.roll_no}" style="position: absolute; top: 40px; right: 40px; width: 100px; height: 100px;"></div>
                
                <div style="display: flex; justify-content: space-between; margin-bottom: 20px; font-size: 14px;">
                    <div style="width: 45%;">
                        <div style="display: flex; margin-bottom: 8px;"><div style="font-weight: bold; width: 120px;">Roll No.</div><div style="border-bottom: 1px solid #000; flex-grow: 1; text-align: center;">: ${student.roll_no}</div></div>
                        <div style="display: flex; margin-bottom: 8px;"><div style="font-weight: bold; width: 120px;">Reg/Ref No</div><div style="border-bottom: 1px solid #000; flex-grow: 1; text-align: center;">: ${student.reg_no || ''}</div></div>
                        <div style="display: flex; margin-bottom: 8px;"><div style="font-weight: bold; width: 120px;">Result Status</div><div style="border-bottom: 1px solid #000; flex-grow: 1; text-align: center;">: ${result.status}</div></div>
                    </div>
                    <div style="width: 45%;">
                        <div style="display: flex; margin-bottom: 8px;"><div style="font-weight: bold; width: 120px;">Class</div><div style="border-bottom: 1px solid #000; flex-grow: 1; text-align: center;">: ${student.class_name}</div></div>
                        <div style="display: flex; margin-bottom: 8px;"><div style="font-weight: bold; width: 120px;">Session</div><div style="border-bottom: 1px solid #000; flex-grow: 1; text-align: center;">: ${student.session_year || '2026-2027'}</div></div>
                        <div style="display: flex; margin-bottom: 8px;"><div style="font-weight: bold; width: 120px;">Exam</div><div style="border-bottom: 1px solid #000; flex-grow: 1; text-align: center;">: ${result.term || 'Final Term'}</div></div>
                    </div>
                </div>
                
                <div style="display: flex; justify-content: space-between; margin-bottom: 20px; align-items: flex-end;">
                    <div style="width: 70%;">
                        <div style="display: flex; margin-bottom: 15px;"><div style="font-weight: bold; width: 150px;">Student Name:</div><div style="border-bottom: 1px solid #000; flex-grow: 1; text-align: left; padding-left:10px;">${student.name}</div></div>
                        <div style="display: flex;"><div style="font-weight: bold; width: 150px;">Father's Name:</div><div style="border-bottom: 1px solid #000; flex-grow: 1; text-align: left; padding-left:10px;">${student.father_name}</div></div>
                    </div>
                    <div>
                        <div style="width: 100px; height: 100px; border: 2px solid #333; position: relative; overflow: hidden; box-sizing: border-box; background-color: #f9f9f9;">
                            ${student.photo ? `<img src="${student.photo}" style="position: absolute; top: 0; left: 0; width: 100%; height: 100%; object-fit: cover; z-index: 1;">` : ''}
                            <div style="position: absolute; bottom: 0; left: 0; width: 100%; background: rgba(255,255,255,0.85); text-align: center; font-size: 11px; padding: 3px 0; font-weight: bold; z-index: 2; border-top: 1px solid rgba(0,0,0,0.1);">
                                Comp ID<br>${student.campus_id || ''}
                            </div>
                        </div>
                    </div>
                </div>
                
                <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px; text-align: center;">
                    <thead>
                        <tr>
                            <th style="border: 1px solid #333; padding: 8px; background: #3b5998; color: #fff; width: 10%;">Sr.No:</th>
                            <th style="border: 1px solid #333; padding: 8px; background: #3b5998; color: #fff; width: 40%;">Subject</th>
                            <th style="border: 1px solid #333; padding: 8px; background: #3b5998; color: #fff; width: 15%;">Max Marks</th>
                            <th style="border: 1px solid #333; padding: 8px; background: #3b5998; color: #fff; width: 15%;">Obt Marks</th>
                            <th style="border: 1px solid #333; padding: 8px; background: #3b5998; color: #fff; width: 20%;">Marks%</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${marksHTML}
                    </tbody>
                </table>
                
                <div style="display: flex; justify-content: space-between; margin-bottom: 40px; align-items: stretch;">
                    <div style="width: 30%;">
                        <div style="display: flex;"><div style="font-weight: bold; width:100px;">Total Marks</div><div style="border: 1px solid #000; flex-grow: 1; text-align: center; height: 25px;">${result.total_marks}</div></div>
                        <div style="display: flex; margin-top: 15px;"><div style="font-weight: bold; width:100px;">Percentage %</div><div style="border: 1px solid #000; flex-grow: 1; text-align: center; height: 25px;">${result.percentage}</div></div>
                        <div style="display: flex; margin-top: 15px;"><div style="font-weight: bold; width:100px;">Position</div><div style="border: 1px solid #000; flex-grow: 1; text-align: center; height: 25px;">${result.position || ''}</div></div>
                    </div>
                    <div style="width: 30%;">
                        <div style="display: flex;"><div style="font-weight: bold; width:100px;">Obtained Marks</div><div style="border: 1px solid #000; flex-grow: 1; text-align: center; height: 25px;">${result.obtained_marks}</div></div>
                        <div style="display: flex; margin-top: 15px;"><div style="font-weight: bold; width:100px;">Grade</div><div style="border: 1px solid #000; flex-grow: 1; text-align: center; height: 25px;">${result.grade}</div></div>
                        <div style="display: flex; margin-top: 15px;"><div style="font-weight: bold; width:100px;">Remarks</div><div style="border: 1px solid #000; flex-grow: 1; text-align: center; height: 25px;">${result.remarks}</div></div>
                    </div>
                    <div style="width: 30%;">
                        <div style="border: 2px solid #333; padding: 15px; text-align: center; height: 100%; box-sizing: border-box; display:flex; flex-direction:column; justify-content:center;">
                            <div style="color: #3b5998; font-size: 24px; font-weight: bold; margin-bottom: 5px;">Grade ${result.grade}</div>
                            <div style="font-size: 14px;">${result.remarks}</div>
                        </div>
                    </div>
                </div>
                
                <div style="display: flex; justify-content: space-between; margin-top: 50px;">
                    <div style="text-align: center; width: 200px;">
                        <div style="border-top: 1px solid #000; padding-top: 5px;">PRINCIPAL SIGNATURE</div>
                    </div>
                    <div style="text-align: center; width: 200px;">
                        <div style="border-top: 1px solid #000; padding-top: 5px;">EXAMINATION HEAD</div>
                    </div>
                </div>
                
                <div style="text-align: center; margin-top: 30px; font-size: 14px; color: #3b5998; font-weight: bold;">
                    For mistakes and any other query please call or whatsapp 03001232192
                </div>
            </div>
        `;
    },

    async loadSecurityLogs() {
        const res = await fetch('/api/security_logs');
        const logs = await res.json();
        const tbody = document.querySelector('#security-logs-table tbody');
        tbody.innerHTML = logs.map(l => `
            <tr>
                <td>${l.timestamp}</td>
                <td>${l.event_type}</td>
                <td>${l.description}</td>
                <td>${l.ip_address}</td>
                <td style="max-width:150px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${l.browser}">${l.browser}</td>
            </tr>
        `).join('');
    },
    
    // --- SETTINGS LOGIC ---
    async loadSettings() {
        try {
            const res = await fetch('/api/settings');
            if (res.ok) {
                const data = await res.json();
                document.getElementById('config-db-url').value = data.database_url || '';
            }
        } catch (e) {
            console.error('Failed to load settings', e);
        }
    },
    
    async saveSettings(e) {
        e.preventDefault();
        const dbUrl = document.getElementById('config-db-url').value.trim();
        
        try {
            const res = await fetch('/api/settings', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ database_url: dbUrl })
            });
            
            if (res.ok) {
                Swal.fire({
                    title: 'Configuration Saved!',
                    text: 'To apply these database changes, you must manually restart the Flask server in your terminal (Press Ctrl+C, then type python app.py).',
                    icon: 'warning',
                    confirmButtonText: 'Understood'
                });
            } else {
                Swal.fire('Error', 'Failed to save configuration.', 'error');
            }
        } catch (e) {
            Swal.fire('Error', 'Connection failed.', 'error');
        }
    },
    
    // --- SCANNER LOGIC ---

    playBeep() {
        try {
            const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
            const oscillator = audioCtx.createOscillator();
            const gainNode = audioCtx.createGain();

            oscillator.connect(gainNode);
            gainNode.connect(audioCtx.destination);

            oscillator.type = 'sine';
            oscillator.frequency.setValueAtTime(1050, audioCtx.currentTime);
            gainNode.gain.setValueAtTime(0.8, audioCtx.currentTime);
            gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.35);

            oscillator.start(audioCtx.currentTime);
            oscillator.stop(audioCtx.currentTime + 0.35);
        } catch (e) {
            console.warn('Beep failed:', e);
        }
    },

    speakText(text) {
        if ('speechSynthesis' in window) {
            window.speechSynthesis.cancel(); // cancel any ongoing speech
            const utterance = new SpeechSynthesisUtterance(text);
            utterance.lang = 'en-US';
            utterance.rate = 0.95;
            utterance.pitch = 1;
            utterance.volume = 1;
            window.speechSynthesis.speak(utterance);
        }
    },

    startScanner() {
        if (!this.html5QrcodeScanner) {
            this.html5QrcodeScanner = new Html5QrcodeScanner(
                "qr-reader", { fps: 10, qrbox: 250 }, false);
        }
        
        document.getElementById('qr-reader-results').innerText = '';
        
        this.html5QrcodeScanner.render((decodedText, decodedResult) => {
            // on success — play beep and announce roll number
            const isValid = decodedText.includes(window.location.origin);

            if (isValid) {
                // Extract roll number from URL (last path segment)
                const rollNo = decodedText.split('/').pop();

                this.playBeep();
                this.speakText(`Result found for Roll Number ${rollNo}`);

                document.getElementById('qr-reader-results').innerText = `✅ Result found for Roll No: ${rollNo} — Redirecting...`;
                this.html5QrcodeScanner.clear();

                setTimeout(() => {
                    window.location.href = decodedText;
                }, 2000);
            } else {
                this.playBeep();
                document.getElementById('qr-reader-results').innerText = '⚠️ Invalid QR Code.';
                this.html5QrcodeScanner.clear();
                setTimeout(() => {
                    Swal.fire('Warning', 'This QR Code is not generated by this EGS System.', 'warning');
                    this.startScanner(); // restart
                }, 500);
            }
        }, (error) => {
            // scan failure, ignore
        });
    },
    
    stopScanner() {
        if (this.html5QrcodeScanner) {
            this.html5QrcodeScanner.clear().catch(e => console.error(e));
        }
    }
};

window.MainApp = MainApp;
document.addEventListener('DOMContentLoaded', () => MainApp.init());
