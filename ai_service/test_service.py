import sys
print(f"Python version: {sys.version}")

try:
    import fastapi
    import uvicorn
    import pydantic
    import anthropic
    import json_repair
    import pypdf
    import docx
    import PIL
    print("✅ All Python AI Engine dependencies imported successfully!")
except ImportError as e:
    print(f"❌ Import error: {e}")
    sys.exit(1)
