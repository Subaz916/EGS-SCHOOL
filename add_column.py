import sqlite3
import os

db_path = 'instance/egs.db'
if os.path.exists(db_path):
    conn = sqlite3.connect(db_path)
    try:
        conn.execute("ALTER TABLE result ADD COLUMN term VARCHAR(50) DEFAULT 'Final Term'")
        print("Column added successfully")
    except Exception as e:
        print("Error:", e)
    conn.commit()
    conn.close()
else:
    print("Database not found at", db_path)
