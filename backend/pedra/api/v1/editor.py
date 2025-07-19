from fastapi import APIRouter, HTTPException, status, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from pedra.models.editor import Editor
from pedra.serializers.editor import EditorRegister
from pedra.database.utils import get_db
from passlib.context import CryptContext

router = APIRouter(tags=["Editors"], prefix="/editors")

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

def hash_password(password: str) -> str:
    return pwd_context.hash(password)

@router.post("/register", status_code=status.HTTP_201_CREATED)
async def register_editor(editor: EditorRegister, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Editor).where(Editor.email == editor.email))
    existing_editor = result.scalar_one_or_none()

    if existing_editor:
        raise HTTPException(
            status_code=400,
            detail="Editor with this email already exists",
        )

    new_editor = Editor(
        name=editor.name,
        email=editor.email,
        phone=editor.phone,
        password=hash_password(editor.password),
    )

    db.add(new_editor)
    await db.commit()
    await db.refresh(new_editor)

    return {
        "id": str(new_editor.id),
        "name": new_editor.name,
        "email": new_editor.email,
        "phone": new_editor.phone,
    }
