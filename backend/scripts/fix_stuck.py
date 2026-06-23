import sqlite3

db_path = "roadwatch_ai.db"
conn = sqlite3.connect(db_path)
cur = conn.cursor()
cur.execute("SELECT id, status, title FROM survey_runs WHERE status='processing'")
rows = cur.fetchall()
print("Stuck surveys:", rows)
cur.execute("UPDATE survey_runs SET status='failed' WHERE status='processing'")
conn.commit()
print("Reset", cur.rowcount, "surveys to failed")
conn.close()
