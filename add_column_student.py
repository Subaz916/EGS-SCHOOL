import sqlite3
import os

db_path = 'instance/egs.db'
if os.path.exists(db_path):
    conn = sqlite3.connect(db_path)
    try:
        conn.execute("ALTER TABLE student ADD COLUMN phone TEXT")
        print("Column phone added successfully")
    except Exception as e:
        print("Error:", e)
    conn.commit()
    conn.close()
else:
    print("Database not found at", db_path)
