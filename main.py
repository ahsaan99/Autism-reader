import json
import uuid
from pathlib import Path

from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse


BASE_DIR = Path(__file__).resolve().parent
UPLOAD_DIR = BASE_DIR / "uploads"
FRONTEND_DIR = BASE_DIR / "frontend"
DATABASE_FILE = BASE_DIR / "poems.json"

UPLOAD_DIR.mkdir(exist_ok=True)

app = FastAPI(title="Lesson Bridge API")



def load_poems():
    with open(DATABASE_FILE, "r", encoding="utf-8") as file:
        return json.load(file)



@app.get("/")
async def home():
    return FileResponse(FRONTEND_DIR / "index.html")



@app.post("/upload")
async def upload_poem(file: UploadFile = File(...)):

    allowed_types = ["image/jpeg", "image/png", "image/webp"]

    if file.content_type not in allowed_types:
        raise HTTPException(
            status_code=400,
            detail="Please upload a JPG, PNG or WEBP image."
        )

    # Limit file size to 8 MB
    content = await file.read()

    if len(content) > 8 * 1024 * 1024:
        raise HTTPException(
            status_code=400,
            detail="Image must be smaller than 8 MB."
        )

    # Identify the poem using its filename
    original_filename = Path(file.filename or "").name
    poem_id = Path(original_filename).stem.lower()

    poems = load_poems()

    if poem_id not in poems:
        raise HTTPException(
            status_code=404,
            detail="This poem is not available in our demonstration database."
        )

    # Save uploaded image with a unique name
    extension = Path(original_filename).suffix.lower()
    saved_name = f"{uuid.uuid4().hex}{extension}"

    with open(UPLOAD_DIR / saved_name, "wb") as output:
        output.write(content)

    return {
        "success": True,
        "poem_id": poem_id,
        "analysis": poems[poem_id]
    }





app.mount("/", StaticFiles(directory=FRONTEND_DIR, html=True), name="frontend")



# RUN SERVER


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "main:app",
        host="127.0.0.1",
        port=8000,
        reload=True
    )