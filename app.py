from flask import Flask, render_template, request, redirect, url_for, jsonify, flash, session, send_file
from db_util import (
    get_all_users, get_user_details, update_user_to_db,
    get_active_users, get_expiring_users, get_expired_users,
    EXPIRING_DAYS, create_user, delete_user, create_tables
)
import base64
import bcrypt
import sqlite3
import os
from functools import wraps
from datetime import datetime, timedelta

app = Flask(__name__)
app.secret_key = 'your-secret-key-change-this-in-production-make-it-long-and-random'
app.permanent_session_lifetime = timedelta(days=1)  # Session expires after 1 day

# Initialize database tables
create_tables()

# Login required decorator
def login_required(f):
    @wraps(f)
    def decorated_function(*args, **kwargs):
        if 'user_id' not in session or 'user_role' not in session:
            flash('Please log in to access this page.', 'warning')
            return redirect(url_for('login'))
        
        # Check if user is admin
        if session.get('user_role') != 'admin':
            flash('Admin privileges required to access this page.', 'error')
            return redirect(url_for('login'))
        
        return f(*args, **kwargs)
    return decorated_function

# Authentication helper functions
def authenticate_user(username, password):
    """Authenticate user credentials and return user data if valid"""
    try:
        with sqlite3.connect('pubfitnessstudio.db') as conn:
            conn.row_factory = sqlite3.Row
            cursor = conn.cursor()
            
            # Get user by username
            cursor.execute("SELECT * FROM users WHERE username = ?", (username,))
            user = cursor.fetchone()
            
            if user and bcrypt.checkpw(password.encode('utf-8'), user['password'].encode('utf-8')):
                # Return user data without password
                user_data = dict(user)
                user_data.pop('password', None)
                return user_data
            
            return None
    except Exception as e:
        print(f"Authentication error: {e}")
        return None

@app.route('/login', methods=['GET', 'POST'])
def login():
    # If user is already logged in, redirect to home
    if 'user_id' in session and session.get('user_role') == 'admin':
        return redirect(url_for('home'))
    
    if request.method == 'POST':
        username = request.form.get('username')
        password = request.form.get('password')
        remember_me = request.form.get('remember_me')
        
        if not username or not password:
            flash('Please enter both username and password.', 'error')
            return render_template('login.html')
        
        user = authenticate_user(username, password)
        if user and user.get('role') == 'admin':
            # Set up session
            session.permanent = bool(remember_me)
            session['user_id'] = user['user_id']
            session['username'] = user['username']
            session['user_role'] = user['role']
            session['login_time'] = datetime.now().isoformat()
            
            flash(f'Welcome back, {user["username"]}!', 'success')
            
            # Redirect to next page if specified, otherwise home
            next_page = request.args.get('next')
            return redirect(next_page or url_for('home'))
        else:
            flash('Invalid credentials or insufficient privileges. Only admin users can access this dashboard.', 'error')
    
    return render_template('login.html')

@app.route('/logout')
def logout():
    username = session.get('username', 'User')
    session.clear()
    flash(f'You have been successfully logged out, {username}.', 'info')
    return redirect(url_for('login'))

@app.route("/")
@login_required
def home():
    all_users = get_all_users()
    active_users = get_active_users()
    expiring_users = get_expiring_users()
    expired_users = get_expired_users()

    stats = {
        "all": len(all_users),
        "active": len(active_users),
        "expiring": len(expiring_users),
        "expired": len(expired_users),
    }

    return render_template(
        "home.html",
        stats=stats,
        all_users=all_users,
        active_users=active_users,
        expiring_users=expiring_users,
        expired_users=expired_users,
        expiring_days=EXPIRING_DAYS
    )

@app.route("/users")
@login_required
def dashboard():
    return redirect(url_for('home'))

@app.route("/user/<user_id>/update", methods=["GET", "POST"])
@login_required
def update_user(user_id):
    if request.method == "POST":
        update_type = request.form.get("update_type")
        data = {}
        
        try:
            if update_type == "password":
                data["update_password"] = request.form["update_password"]

            elif update_type == "profile_img":
                file = request.files.get("file")
                if file:
                    data["file"] = file.read()

            elif update_type == "subscription":
                data["sub_start_date"] = request.form["sub_start_date"]
                data["sub_end_date"] = request.form["sub_end_date"]

            elif update_type == "device_id":
                data["device_id"] = request.form["device_id"]

            elif update_type == "goals":
                data = {
                    "calories_goal": request.form["calories_goal"],
                    "proteins_goal": request.form["proteins_goal"],
                    "fats_goal": request.form["fats_goal"],
                    "carbs_goal": request.form["carbs_goal"],
                }

            elif update_type == "personal_info":
                data = {
                    "gender": request.form["gender"],
                    "dob": request.form["dob"],
                    "height": request.form["height"],
                    "weight": request.form["weight"],
                }

            update_user_to_db(user_id, update_type, data)
            flash(f"User {update_type} updated successfully!", "success")
            return redirect(url_for("home"))
        except Exception as e:
            flash(f"Error updating user: {str(e)}", "error")

    user = get_user_details(user_id)
    if not user:
        flash("User not found", "error")
        return redirect(url_for("home"))
    return render_template("update.html", user=user)


@app.route('/register', methods=['GET', 'POST'])
@login_required
def register():
    if request.method == 'POST':
        try:
            # Handle file upload
            profile_img = None
            if 'profile_img' in request.files:
                file = request.files['profile_img']
                if file and file.filename != '':
                    profile_img = file.read()
            
            data = {
                'role': request.form['role'],
                'username': request.form['username'],
                'password': request.form['password'],
                'phone_no': request.form['phone_no'],
                'profile_img': profile_img,
                'sub_start_date': request.form['sub_start_date'],
                'sub_end_date': request.form['sub_end_date'],
                'gender': request.form['gender'],
                'dob': request.form['dob'],
                'calories_goal': request.form.get('calories_goal') or None,
                'proteins_goal': request.form.get('proteins_goal') or None,
                'fats_goal': request.form.get('fats_goal') or None,
                'carbs_goal': request.form.get('carbs_goal') or None,
                'height': request.form.get('height') or None,
                'weight': request.form.get('weight') or None
            }
            
            res = create_user(data)
            if res['status'] == 'success':
                flash('User registered successfully!', 'success')
                return redirect(url_for('home'))
            else:
                flash(f'Registration failed: {res["message"]}', 'error')
        except Exception as e:
            flash(f'Registration failed: {str(e)}', 'error')
    
    return render_template('register.html')

@app.route('/delete_users')
@login_required
def delete_users_page():
    return render_template('delete_users.html')

@app.route('/create_new_user', methods=['POST'])
@login_required
def create_new_user():
    data = request.get_json()
    res = create_user(data)
    return jsonify(res)

@app.route('/delete_user', methods=['POST'])
@login_required
def remove_user():
    data = request.get_json()
    res = delete_user(data.get('user_id'))
    if res['status'] == 'success':
        flash('User deleted successfully!', 'success')
    else:
        flash(f'Delete failed: {res["message"]}', 'error')
    return jsonify(res)

@app.route('/download_database')
@login_required
def download_database():
    """Allow admin users to download the SQLite database file"""
    try:
        db_path = 'pubfitnessstudio.db'
        if not os.path.exists(db_path):
            flash('Database file not found.', 'error')
            return redirect(url_for('home'))
        
        # Create a timestamp for the filename
        timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
        download_filename = f'gym_database_backup_{timestamp}.db'
        
        return send_file(
            db_path,
            as_attachment=True,
            download_name=download_filename,
            mimetype='application/octet-stream'
        )
    except Exception as e:
        flash(f'Error downloading database: {str(e)}', 'error')
        return redirect(url_for('home'))

@app.route('/api/users')
@login_required
def get_users_api():
    """API endpoint to get users data in JSON format"""
    try:
        all_users = get_all_users()
        active_users = get_active_users()
        expiring_users = get_expiring_users()
        expired_users = get_expired_users()
        
        return jsonify({
            'status': 'success',
            'data': {
                'all_users': all_users,
                'active_users': active_users,
                'expiring_users': expiring_users,
                'expired_users': expired_users,
                'stats': {
                    'all': len(all_users),
                    'active': len(active_users),
                    'expiring': len(expiring_users),
                    'expired': len(expired_users)
                }
            }
        })
    except Exception as e:
        return jsonify({
            'status': 'error',
            'message': str(e)
        }), 500

if __name__ == "__main__":
    app.run(debug=True, host="0.0.0.0", port=5000)
