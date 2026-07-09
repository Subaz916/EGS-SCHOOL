from flask import Flask, render_template, request, jsonify, redirect, url_for, flash
from flask_sqlalchemy import SQLAlchemy
from flask_login import LoginManager, UserMixin, login_user, login_required, logout_user, current_user
import os
import json
from datetime import datetime

app = Flask(__name__)
app.config['SECRET_KEY'] = os.environ.get('SECRET_KEY', 'egs_super_secret_key')

CONFIG_FILE = 'config.json'

def load_config():
    if os.path.exists(CONFIG_FILE):
        with open(CONFIG_FILE, 'r') as f:
            return json.load(f)
    return {}

config_data = load_config()

# Use env var first, then config.json, then fallback to SQLite
# On Vercel (serverless), use /tmp for writable SQLite storage
db_url = os.environ.get('DATABASE_URL') or config_data.get('DATABASE_URL')
if not db_url:
    # /tmp is the only writable dir on Vercel serverless
    sqlite_path = '/tmp/egs.db' if os.environ.get('VERCEL') else 'instance/egs.db'
    db_url = f'sqlite:///{sqlite_path}'
if db_url.startswith("postgres://"):
    db_url = db_url.replace("postgres://", "postgresql://", 1)
app.config['SQLALCHEMY_DATABASE_URI'] = db_url

app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False

db = SQLAlchemy(app)
login_manager = LoginManager()
login_manager.init_app(app)
login_manager.login_view = 'login'

# --- MODELS ---
class Admin(UserMixin, db.Model):
    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(50), unique=True, nullable=False)
    password = db.Column(db.String(100), nullable=False)

class Student(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    roll_no = db.Column(db.String(50), unique=True, nullable=False)
    reg_no = db.Column(db.String(50), nullable=False)
    name = db.Column(db.String(100), nullable=False)
    father_name = db.Column(db.String(100), nullable=False)
    class_name = db.Column(db.String(20), nullable=False)
    campus_id = db.Column(db.String(50), nullable=False)
    session_year = db.Column(db.String(20), nullable=False)
    status = db.Column(db.String(20), default='Active')
    phone = db.Column(db.String(20), nullable=True)
    photo = db.Column(db.Text, nullable=True) # Base64 string
    subjects_data = db.Column(db.Text, nullable=True) # JSON string
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    result = db.relationship('Result', backref='student', cascade="all, delete-orphan", uselist=False)

class Result(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    student_id = db.Column(db.Integer, db.ForeignKey('student.id'), nullable=False, unique=True)
    total_marks = db.Column(db.Float, nullable=False)
    obtained_marks = db.Column(db.Float, nullable=False)
    percentage = db.Column(db.Float, nullable=False)
    grade = db.Column(db.String(5), nullable=False)
    remarks = db.Column(db.String(100), nullable=False)
    status = db.Column(db.String(10), nullable=False) # PASS/FAIL
    marks_data = db.Column(db.Text, nullable=False) # JSON string
    term = db.Column(db.String(50), default='Final Term')
    issued_date = db.Column(db.DateTime, default=datetime.utcnow)

class SecurityLog(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    event_type = db.Column(db.String(50))
    description = db.Column(db.String(200))
    ip_address = db.Column(db.String(50))
    browser = db.Column(db.String(200))
    timestamp = db.Column(db.DateTime, default=datetime.utcnow)

@login_manager.user_loader
def load_user(user_id):
    return Admin.query.get(int(user_id))

# --- ROUTES ---
@app.route('/')
def index():
    if current_user.is_authenticated:
        return redirect(url_for('dashboard'))
    return render_template('index.html')

@app.route('/dashboard')
@login_required
def dashboard():
    return render_template('dashboard.html')

@app.route('/login', methods=['GET', 'POST'])
def login():
    if current_user.is_authenticated:
        return redirect(url_for('dashboard'))
    
    if request.method == 'POST':
        username = request.form.get('username')
        password = request.form.get('password')
        
        # Admin authentication
        admin = Admin.query.filter_by(username=username).first()
        if admin and admin.password == password:
            login_user(admin)
            log_security_event('Login Success', f'Admin {username} logged in', request)
            return redirect(url_for('dashboard'))
        else:
            log_security_event('Login Failed', f'Failed attempt for {username}', request)
            flash('Invalid credentials')
            return redirect(url_for('login'))
            
    return render_template('login.html')

@app.route('/logout')
@login_required
def logout():
    log_security_event('Logout', f'Admin {current_user.username} logged out', request)
    logout_user()
    return redirect(url_for('login'))

# --- API ENDPOINTS ---

@app.route('/api/stats', methods=['GET'])
@login_required
def get_stats():
    total_students = Student.query.count()
    total_issued = Result.query.count()
    
    # Recent activity can just be security logs for demo
    activities = SecurityLog.query.order_by(SecurityLog.timestamp.desc()).limit(5).all()
    acts = [{"desc": a.description, "time": a.timestamp.strftime("%I:%M %p")} for a in activities]
    
    return jsonify({
        'total_students': total_students,
        'total_classes': 10, # 1-10
        'total_issued': total_issued,
        'pending': max(0, total_students - total_issued),
        'activities': acts
    })

@app.route('/api/students', methods=['GET', 'POST'])
@login_required
def handle_students():
    if request.method == 'POST':
        data = request.json
        student_id = data.get('id')
        try:
            if student_id:
                # Update
                student = Student.query.get(student_id)
                student.name = data['name']
                student.reg_no = data['reg_no']
                student.father_name = data['father_name']
                student.class_name = data['class_name']
                student.campus_id = data['campus_id']
                student.session_year = data.get('session_year', student.session_year)
                student.phone = data.get('phone', None)
                student.subjects_data = data.get('subjects_data', None)
                if 'photo' in data and data['photo']:
                    student.photo = data['photo']
            else:
                # Create
                student = Student(
                    roll_no=data['roll_no'],
                    reg_no=data['reg_no'],
                    name=data['name'],
                    father_name=data['father_name'],
                    class_name=data['class_name'],
                    campus_id=data['campus_id'],
                    session_year=data.get('session_year', '2026-2027'),
                    phone=data.get('phone', None),
                    subjects_data=data.get('subjects_data', None),
                    photo=data.get('photo', None)
                )
                db.session.add(student)
            db.session.commit()
            return jsonify({'success': True})
        except Exception as e:
            db.session.rollback()
            return jsonify({'success': False, 'error': str(e)}), 400

    else:
        students = Student.query.order_by(Student.created_at.desc()).all()
        return jsonify([{
            'id': s.id,
            'roll_no': s.roll_no,
            'reg_no': s.reg_no,
            'name': s.name,
            'father_name': s.father_name,
            'class_name': s.class_name,
            'campus_id': s.campus_id,
            'session': s.session_year,
            'phone': s.phone,
            'status': s.status,
            'photo': s.photo,
            'subjects_data': s.subjects_data
        } for s in students])

@app.route('/api/students/<int:id>', methods=['DELETE'])
@login_required
def delete_student(id):
    student = Student.query.get_or_404(id)
    db.session.delete(student)
    db.session.commit()
    return jsonify({'success': True})

@app.route('/api/student_by_roll/<roll_no>', methods=['GET'])
def get_student_by_roll(roll_no):
    student = Student.query.filter_by(roll_no=roll_no).first()
    if student:
        return jsonify({
            'id': student.id,
            'name': student.name,
            'father_name': student.father_name,
            'roll_no': student.roll_no,
            'class_name': student.class_name,
            'session': student.session_year,
            'campus_id': student.campus_id,
            'phone': student.phone,
            'photo': student.photo,
            'subjects_data': student.subjects_data,
            'has_result': student.result is not None
        })
    return jsonify({'error': 'Not found'}), 404

@app.route('/api/results', methods=['GET', 'POST'])
@login_required
def handle_results():
    if request.method == 'POST':
        data = request.json
        try:
            # Delete existing result if re-issuing
            Result.query.filter_by(student_id=data['student_id']).delete()
            
            result = Result(
                student_id=data['student_id'],
                total_marks=data['total_marks'],
                obtained_marks=data['obtained_marks'],
                percentage=data['percentage'],
                grade=data['grade'],
                remarks=data['remarks'],
                status=data['status'],
                marks_data=data['marks_data'],
                term=data.get('term', 'Final Term')
            )
            db.session.add(result)
            db.session.commit()
            return jsonify({'success': True})
        except Exception as e:
            db.session.rollback()
            return jsonify({'success': False, 'error': str(e)}), 400
            
    else:
        # GET Issued Results
        results = Result.query.join(Student).order_by(Result.percentage.desc()).all()
        
        # Calculate positions locally
        class_groups = {}
        for r in results:
            cls = r.student.class_name
            if cls not in class_groups:
                class_groups[cls] = []
            class_groups[cls].append(r)
            
        data = []
        for cls, group in class_groups.items():
            group.sort(key=lambda x: x.percentage, reverse=True)
            for i, r in enumerate(group):
                data.append({
                    'student_id': r.student_id,
                    'roll_no': r.student.roll_no,
                    'name': r.student.name,
                    'class_name': r.student.class_name,
                    'percentage': r.percentage,
                    'grade': r.grade,
                    'status': r.status,
                    'position': i + 1,
                    'phone': r.student.phone,
                    'marks_data': r.marks_data,
                    'term': r.term,
                    'issued_date': r.issued_date.strftime("%Y-%m-%d")
                })
        return jsonify(data)

@app.route('/api/log_security', methods=['POST'])
def log_security_post():
    data = request.json
    log_security_event(data.get('event_type'), data.get('description'), request)
    return jsonify({'success': True})
    
@app.route('/api/security_logs', methods=['GET'])
@login_required
def get_security_logs():
    logs = SecurityLog.query.order_by(SecurityLog.timestamp.desc()).limit(100).all()
    return jsonify([{
        'timestamp': l.timestamp.strftime("%Y-%m-%d %H:%M:%S"),
        'event_type': l.event_type,
        'description': l.description,
        'ip_address': l.ip_address,
        'browser': l.browser
    } for l in logs])

def log_security_event(event_type, description, req):
    ip = req.remote_addr
    ua = req.headers.get('User-Agent', 'Unknown')
    log = SecurityLog(event_type=event_type, description=description, ip_address=ip, browser=ua)
    db.session.add(log)
    db.session.commit()

@app.route('/api/settings', methods=['GET', 'POST'])
@login_required
def handle_settings():
    if request.method == 'POST':
        data = request.json
        db_url = data.get('database_url', '').strip()
        config_data = load_config()
        if db_url:
            config_data['DATABASE_URL'] = db_url
        else:
            config_data.pop('DATABASE_URL', None) # Revert to SQLite
            
        with open(CONFIG_FILE, 'w') as f:
            json.dump(config_data, f)
            
        return jsonify({'success': True})
    else:
        config_data = load_config()
        return jsonify({'database_url': config_data.get('DATABASE_URL', '')})

@app.route('/result/<roll_no>', methods=['GET'])
def public_result(roll_no):
    student = Student.query.filter_by(roll_no=roll_no).first()
    if not student or not student.result:
        return "Result not found", 404
        
    r = student.result
    result_data = {
        'name': student.name,
        'father_name': student.father_name,
        'roll_no': student.roll_no,
        'reg_no': student.reg_no,
        'class_name': student.class_name,
        'session_year': student.session_year,
        'campus_id': student.campus_id,
        'phone': student.phone,
        'photo': student.photo,
        'subjects_data': json.loads(student.subjects_data) if student.subjects_data else None,
        'status': r.status,
        'total_marks': r.total_marks,
        'obtained_marks': r.obtained_marks,
        'percentage': r.percentage,
        'grade': r.grade,
        'remarks': r.remarks,
        'term': r.term,
        'marks_data': json.loads(r.marks_data),
    }
    
    # Calculate position
    results_in_class = Result.query.join(Student).filter(Student.class_name == student.class_name).order_by(Result.percentage.desc()).all()
    position = 1
    for i, res in enumerate(results_in_class):
        if res.student_id == student.id:
            position = i + 1
            break
            
    result_data['position'] = position
    
    return render_template('public_result.html', data=result_data)

def init_db():
    with app.app_context():
        db.create_all()
        if not Admin.query.first():
            admin = Admin(username='admin', password='password123')
            db.session.add(admin)
            db.session.commit()

# Initialize DB on module load (required for Vercel serverless cold starts)
init_db()

if __name__ == '__main__':
    app.run(debug=True, port=5000)
