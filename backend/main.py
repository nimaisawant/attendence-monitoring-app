import os
os.environ["TF_USE_LEGACY_KERAS"] = "1"

import shutil
from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from database import get_db, init_db
from deepface import DeepFace
import datetime
import uuid

# Initialize FastAPI and DB
app = FastAPI()
init_db()

# Ensure directories exist
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
FACES_DIR = os.path.join(BASE_DIR, '..', 'data', 'faces')
TEMP_DIR = os.path.join(BASE_DIR, '..', 'data', 'temp')
os.makedirs(FACES_DIR, exist_ok=True)
os.makedirs(TEMP_DIR, exist_ok=True)

# Mount frontend static files IF they exist (we will create them next)
frontend_dir = os.path.join(BASE_DIR, '..', 'frontend')
os.makedirs(frontend_dir, exist_ok=True)
app.mount("/app", StaticFiles(directory=frontend_dir, html=True), name="frontend")

app.mount("/faces", StaticFiles(directory=FACES_DIR), name="faces")


from typing import List

@app.post("/api/students")
async def register_student(name: str = Form(...), files: List[UploadFile] = File(...)):
    """Registers a new student and saves their reference face images."""
    db = get_db()
    cursor = db.cursor()
    
    # 1. Insert into DB to get ID
    cursor.execute("INSERT INTO students (name) VALUES (?)", (name,))
    db.commit()
    student_id = cursor.lastrowid
    db.close()
    
    # 2. Save all images to data/faces/{student_id}/{index}.jpg
    student_dir = os.path.join(FACES_DIR, str(student_id))
    os.makedirs(student_dir, exist_ok=True)
    
    first_file_path = None
    
    from io import BytesIO
    from PIL import Image

    for index, file in enumerate(files):
        # Validate that the file is an actual image
        content = await file.read()
        try:
            img = Image.open(BytesIO(content))
            img.verify()  # Verifies that it is an image
        except Exception:
            raise HTTPException(status_code=400, detail=f"File {file.filename} is not a valid image.")
        
        file_path = os.path.join(student_dir, f"{index + 1}.jpg")
        if first_file_path is None:
            first_file_path = file_path
            
        with open(file_path, "wb") as buffer:
            buffer.write(content)
            
        # Reset file pointer if needed, but we don't read again

            
    # Pre-compute representation (optional but speeds up first scan)
    if first_file_path:
        try:
            # We do a 'find' against itself just to force building the pkl cache folder
            DeepFace.find(img_path=first_file_path, db_path=FACES_DIR, enforce_detection=False, model_name="Facenet512", detector_backend="opencv")
        except Exception as e:
            print("Initial embedding cache skipped:", e)
        
    return {"message": "Student registered successfully", "student_id": student_id, "name": name, "photos_saved": len(files)}

@app.post("/api/attendance/scan")
async def scan_attendance(file: UploadFile = File(...)):
    """Scans a face and marks attendance if a match is found."""
    # 1. Save temp image
    temp_path = os.path.join(TEMP_DIR, f"{uuid.uuid4()}.jpg")
    with open(temp_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
        
    try:
        # 2. Use DeepFace to find match
        # DeepFace returns a list of pandas dataframes
        dfs = DeepFace.find(img_path=temp_path, db_path=FACES_DIR, enforce_detection=True, model_name="Facenet512", detector_backend="opencv")
        
        if len(dfs) > 0 and len(dfs[0]) > 0:
            df = dfs[0]
            # Get the path of the matched image, e.g. "data/faces/5/1.jpg"
            matched_path = df.iloc[0]['identity']
            
            # Extract student ID assuming the parent folder is the ID
            parent_folder_name = os.path.basename(os.path.dirname(matched_path))
            
            try:
                student_id = int(parent_folder_name)
            except ValueError:
                return JSONResponse(
                    status_code=400, 
                    content={"status": "error", "message": f"Face matched an unassigned image. Please make sure images are registered via the UI. Matched file: {os.path.basename(matched_path)}"}
                )
            
            # 3. Log Attendance
            db = get_db()
            cursor = db.cursor()
            
            # Check if they already checked in today (just a simple check within the last 1 min to prevent spam)
            cursor.execute("""
                SELECT * FROM attendance 
                WHERE student_id = ? AND timestamp > datetime('now','-1 minute')
            """, (student_id,))
            recent = cursor.fetchone()
            
            cursor.execute("SELECT name FROM students WHERE id = ?", (student_id,))
            student = cursor.fetchone()
            
            if not recent:
                cursor.execute("INSERT INTO attendance (student_id) VALUES (?)", (student_id,))
                db.commit()
                db.close()
                msg = "Attendance logged successfully!"
            else:
                db.close()
                msg = "Already logged in recently."
                
            return {"status": "success", "message": msg, "student": {"id": student_id, "name": student['name']}}
        else:
            return JSONResponse(status_code=404, content={"status": "failed", "message": "Face not recognized."})
            
    except Exception as e:
        return JSONResponse(status_code=400, content={"status": "error", "message": str(e)})
    finally:
        # Cleanup temp file
        if os.path.exists(temp_path):
            os.remove(temp_path)

@app.get("/api/attendance")
async def get_attendance():
    """Fetches all attendance records."""
    db = get_db()
    cursor = db.cursor()
    cursor.execute("""
        SELECT a.id, s.name, a.timestamp 
        FROM attendance a
        JOIN students s ON a.student_id = s.id
        ORDER BY a.timestamp DESC
        LIMIT 100
    """)
    records = cursor.fetchall()
    db.close()
    return [{"id": r['id'], "name": r['name'], "timestamp": r['timestamp']} for r in records]

@app.get("/api/students")
async def get_students():
    """Fetches all registered students."""
    db = get_db()
    cursor = db.cursor()
    cursor.execute("SELECT id, name, created_at FROM students ORDER BY created_at DESC")
    records = cursor.fetchall()
    db.close()
    return [{"id": r['id'], "name": r['name'], "created_at": r['created_at']} for r in records]

# Start server instruction
if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
