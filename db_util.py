import os
import uuid
import base64
import bcrypt
import sqlite3

from datetime import datetime

from dotenv import load_dotenv
load_dotenv()


DB_NAME = os.getenv("DB_NAME", "pubfitnessstudio.db")
EXPIRING_DAYS = 7


def create_tables():
    conn = sqlite3.connect(DB_NAME)
    cursor = conn.cursor()

    # Create users table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS users (
        user_id TEXT PRIMARY KEY,
        role TEXT NOT NULL,
        username TEXT NOT NULL,
        password TEXT NOT NULL,
        device_id TEXT,
        phone_no TEXT,
        profile_img BLOB,
        sub_start_date DATE,
        sub_end_date DATE,
        calories_goal INTEGER,
        proteins_goal INTEGER,
        fats_goal INTEGER,
        carbs_goal INTEGER,
        gender TEXT,
        dob DATE,
        height INTEGER,
        weight INTEGER
    )
    """)

    # Create nutrition_data table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS nutrition_data (
        user_id TEXT NOT NULL,
        date DATE NOT NULL,
        breakfast TEXT,
        lunch TEXT,
        snacks TEXT,
        dinner TEXT,
        calories REAL,
        carbs REAL,
        proteins REAL,
        fats REAL,
        water REAL,
        PRIMARY KEY (user_id, date),
        FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE
    )
    """)

    # Check if default admin exists, if not create it
    admin_username = os.getenv("ADMIN_USERNAME", "PubFit")
    admin_password = os.getenv("ADMIN_PASSWORD", "PubFit@123")

    cursor.execute("SELECT COUNT(*) FROM users WHERE username = ?", (admin_username,))
    admin_exists = cursor.fetchone()[0]
    
    if admin_exists == 0:
        # Create default admin user
        admin_id = uuid.uuid4().hex
        
        admin_password = bcrypt.hashpw(admin_password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")
        
        cursor.execute("""
            INSERT INTO users (
                user_id, role, username, password, phone_no, 
                sub_start_date, sub_end_date, calories_goal, proteins_goal, fats_goal, carbs_goal,
                gender, dob
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            admin_id, 'admin', admin_username, admin_password, '9876543210',
            '2024-01-01', '9999-12-31', 2000, 150, 65, 250,
            'prefer_not_to_say', '1990-01-01'
        ))
        
        print("Default admin user created successfully!")

    conn.commit()
    conn.close()
    print("Tables created successfully.")


def create_user(data: dict):
    required_fields = [
        "role", "username", "password", "phone_no", "profile_img",
        "sub_start_date", "sub_end_date", "gender", "dob"
    ]

    # Validate required fields
    for field in required_fields:
        if not data.get(field):
            return {"status": "error", "message": f"Missing required field: {field}"}

    username = data["username"].strip()
    phone_no = data["phone_no"].strip()
    password = data["password"]

    # Validate dates
    try:
        datetime.strptime(data["sub_start_date"], "%Y-%m-%d")
        datetime.strptime(data["sub_end_date"], "%Y-%m-%d")
        datetime.strptime(data["dob"], "%Y-%m-%d")
    except Exception:
        return {"status": "error", "message": "Dates must be in 'YYYY-MM-DD' format"}

    # Generate UUID
    user_id = uuid.uuid4().hex

    # Hash password
    hashed_pw = bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")

    with sqlite3.connect(DB_NAME) as conn:
        with conn:  # commit/rollback handled
            cursor = conn.cursor()

            # Check uniqueness of username and phone_no
            cursor.execute("SELECT 1 FROM users WHERE username = ? OR phone_no = ?", (username, phone_no))
            if cursor.fetchone():
                return {"status": "error", "message": "User with this username or phone number already exists"}

            # Insert new user
            cursor.execute("""
                INSERT INTO users (
                    user_id, role, username, password, phone_no, profile_img,
                    sub_start_date, sub_end_date, gender, dob,
                    height, weight, calories_goal, proteins_goal, fats_goal, carbs_goal, device_id
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                user_id,
                data["role"],
                username,
                hashed_pw,
                phone_no,
                data["profile_img"],   # bytes
                data["sub_start_date"],
                data["sub_end_date"],
                data["gender"],
                data["dob"],
                data.get("height"),
                data.get("weight"),
                data.get("calories_goal"),
                data.get("proteins_goal"),
                data.get("fats_goal"),
                data.get("carbs_goal"),
                data.get("device_id")
            ))

    return {"status": "success", "message": "User created successfully", "user_id": user_id}


def get_user_details(user_id: str):
    with sqlite3.connect(DB_NAME) as conn:
        conn.row_factory = sqlite3.Row
        with conn:
            cursor = conn.execute("SELECT * FROM users WHERE user_id = ?", (user_id,))
            row = cursor.fetchone()
            if not row:
                return None

            # Convert BLOB to base64
            profile_img = None
            if row["profile_img"]:
                b64_str = base64.b64encode(row["profile_img"]).decode("utf-8")
                profile_img = f"data:image/jpeg;base64,{b64_str}"

            # Build dict of all user fields
            user_data = {key: row[key] for key in row.keys()}
            user_data["profile_img"] = profile_img

            # Remove password hash before sending to frontend
            if "password" in user_data:
                user_data.pop("password")

    return user_data


def update_user_to_db(user_id: str, update_type: str, data):
    """
    Update user data based on update_type.
    
    update_type can be one of:
      - "password"       -> data = {"update_password": "newpass"}
      - "profile_img"    -> data = {"file": <binary_image_bytes>}
      - "subscription"   -> data = {"sub_start_date": "YYYY-MM-DD", "sub_end_date": "YYYY-MM-DD"}
      - "device_id"      -> data = {"device_id": "new_device_id"}
      - "goals"          -> data = {"calories_goal": 2000, "proteins_goal": 150, "fats_goal": 65, "carbs_goal": 250}
      - "personal_info"  -> data = {"gender": "male", "dob": "1990-01-01", "height": 175, "weight": 70}
    """
    with sqlite3.connect(DB_NAME) as conn:
        with conn:  # ensures commit/rollback
            cursor = conn.cursor()

            if update_type == "password":
                new_password = data.get("update_password")
                if not new_password:
                    raise ValueError("Password cannot be empty")
                hashed_pw = bcrypt.hashpw(new_password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")
                cursor.execute(
                    "UPDATE users SET password = ? WHERE user_id = ?",
                    (hashed_pw, user_id)
                )

            elif update_type == "profile_img":
                file_bytes = data.get("file")
                if not file_bytes:
                    raise ValueError("Image file is required")
                cursor.execute(
                    "UPDATE users SET profile_img = ? WHERE user_id = ?",
                    (file_bytes, user_id)
                )

            elif update_type == "subscription":
                sub_start_date = data.get("sub_start_date")
                sub_end_date = data.get("sub_end_date")
                # validate format
                try:
                    datetime.strptime(sub_start_date, "%Y-%m-%d")
                    datetime.strptime(sub_end_date, "%Y-%m-%d")
                except Exception:
                    raise ValueError("Dates must be in 'YYYY-MM-DD' format")
                cursor.execute(
                    "UPDATE users SET sub_start_date = ?, sub_end_date = ? WHERE user_id = ?",
                    (sub_start_date, sub_end_date, user_id)
                )

            elif update_type == "device_id":
                device_id = data.get("device_id")
                if not device_id:
                    raise ValueError("Device ID cannot be empty")
                cursor.execute(
                    "UPDATE users SET device_id = ? WHERE user_id = ?",
                    (device_id, user_id)
                )

            elif update_type == "goals":
                calories = data.get("calories_goal")
                proteins = data.get("proteins_goal")
                fats = data.get("fats_goal")
                carbs = data.get("carbs_goal")

                if None in [calories, proteins, fats, carbs]:
                    raise ValueError("All goals (calories, proteins, fats, carbs) must be provided")

                cursor.execute(
                    "UPDATE users SET calories_goal = ?, proteins_goal = ?, fats_goal = ?, carbs_goal = ? WHERE user_id = ?",
                    (calories, proteins, fats, carbs, user_id)
                )

            elif update_type == "personal_info":
                gender = data.get("gender")
                dob = data.get("dob")
                height = data.get("height")
                weight = data.get("weight")

                if dob:
                    try:
                        datetime.strptime(dob, "%Y-%m-%d")
                    except Exception:
                        raise ValueError("DOB must be in 'YYYY-MM-DD' format")

                cursor.execute(
                    "UPDATE users SET gender = ?, dob = ?, height = ?, weight = ? WHERE user_id = ?",
                    (gender, dob, height, weight, user_id)
                )

            else:
                raise ValueError(f"Invalid update_type: {update_type}")

    return {"status": "success", "message": f"{update_type} updated successfully for user {user_id}"}


def delete_user(user_id: str):
    if not user_id:
        return {"status": "error", "message": "user_id is required"}

    with sqlite3.connect(DB_NAME) as conn:
        cursor = conn.cursor()

        # Check if user exists
        cursor.execute("SELECT username FROM users WHERE user_id = ?", (user_id,))
        row = cursor.fetchone()
        if not row:
            return {"status": "error", "message": "User not found"}

        username = row[0]

        # Delete the user
        cursor.execute("DELETE FROM users WHERE user_id = ?", (user_id,))

    return {"status": "success", "message": f"User '{username}' deleted successfully"}


def get_user_list():
    users = []
    with sqlite3.connect(DB_NAME) as conn:
        conn.row_factory = sqlite3.Row
        with conn:
            cursor = conn.execute("SELECT user_id, username, phone_no FROM users")
            rows = cursor.fetchall()
            for row in rows:
                display_name = f"{row['username']} ({row['phone_no']})" if row['phone_no'] else row['username']
                users.append({
                    "user_id": row["user_id"],
                    "user": display_name
                })
    return users


def _fetch_users_by_status(status_filter: str):
    """
    Internal helper: fetch users filtered by subscription status.
    status_filter: "Active", "Expiring", "Expired", "All"
    """
    users = []
    today = datetime.today().date()

    with sqlite3.connect(DB_NAME) as conn:
        conn.row_factory = sqlite3.Row
        with conn:
            cursor = conn.execute("""
                SELECT user_id, username, role, phone_no, sub_start_date, sub_end_date, profile_img
                FROM users
            """)
            rows = cursor.fetchall()

            for row in rows:
                # Parse dates
                try:
                    start_date = datetime.strptime(row["sub_start_date"], "%Y-%m-%d").date() if row["sub_start_date"] else None
                    end_date = datetime.strptime(row["sub_end_date"], "%Y-%m-%d").date() if row["sub_end_date"] else None
                except Exception:
                    start_date, end_date = None, None

                # Subscription duration in months
                subscription_duration = None
                if start_date and end_date:
                    subscription_duration = (end_date.year - start_date.year) * 12 + (end_date.month - start_date.month)

                # Determine status
                status = "Unknown"
                if end_date:
                    if end_date < today:
                        status = "Expired"
                    elif (end_date - today).days <= EXPIRING_DAYS:
                        status = "Expiring"
                    else:
                        status = "Active"

                # Skip if not matching requested status
                if status_filter != "All" and status != status_filter:
                    continue

                # Convert profile image
                profile_img = None
                if row["profile_img"]:
                    b64_str = base64.b64encode(row["profile_img"]).decode("utf-8")
                    profile_img = f"data:image/jpeg;base64,{b64_str}"

                users.append({
                    "user_id": row["user_id"],
                    "username": row["username"],
                    "role": row["role"],
                    "profile_img": profile_img,
                    "phone_no": row["phone_no"],
                    "subscription_duration": subscription_duration,
                    "sub_end_date": row["sub_end_date"],
                    "status": status
                })

    return users


# === Public functions ===
def get_all_users():
    """Return all users"""
    return _fetch_users_by_status("All")

def get_active_users():
    """Return only users with Active status."""
    return _fetch_users_by_status("Active")

def get_expiring_users():
    """Return only users whose subscription expires within EXPIRING_DAYS."""
    return _fetch_users_by_status("Expiring")

def get_expired_users():
    """Return only users whose subscription has already expired."""
    return _fetch_users_by_status("Expired")



