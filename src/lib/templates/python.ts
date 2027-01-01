import type { LanguageDef } from "../languages";

const PYTHON = {
  group: "template",
  kind: "web",
} as const;

export const flask: LanguageDef = {
  ...PYTHON,
  slug: "flask",
  name: "Flask",
  icon: "Flask",
  monogram: "Fl",
  color: "#3BABC3",
  run: "flask --app main run --reload --port 8000",
  entry: "main.py",
  starter: [
    {
      path: "main.py",
      content: `from flask import Flask, jsonify, redirect, render_template_string, request, url_for

app = Flask(__name__)

messages = ["Flask runs in your browser"]

PAGE = """
<!DOCTYPE html>
<title>Flask App</title>
<h1>Hello, Flask</h1>
<ul>
  {% for message in messages %}
  <li>{{ message }}</li>
  {% endfor %}
</ul>
<form method="post" action="{{ url_for('add_message') }}">
  <input name="text" placeholder="New message" required>
  <button>Add</button>
</form>
<p>JSON: <a href="{{ url_for('api_messages') }}">/api/messages</a></p>
"""


@app.get("/")
def home():
    return render_template_string(PAGE, messages=messages)


@app.post("/messages")
def add_message():
    messages.append(request.form["text"])
    return redirect(url_for("home"))


@app.get("/api/messages")
def api_messages():
    return jsonify(messages)
`,
    },
    { path: "requirements.txt", content: "flask==3.1.3\n" },
  ],
};

export const fastapi: LanguageDef = {
  ...PYTHON,
  slug: "fastapi",
  name: "FastAPI",
  icon: "Fastapi",
  monogram: "FA",
  color: "#009688",
  run: "uvicorn main:app --reload --port 8000",
  entry: "main.py",
  starter: [
    {
      path: "main.py",
      content: `from fastapi import FastAPI, HTTPException
from fastapi.responses import HTMLResponse
from pydantic import BaseModel

app = FastAPI()


class Item(BaseModel):
    name: str
    price: float


items = {1: Item(name="Notebook", price=3.5), 2: Item(name="Pen", price=1.2)}


@app.get("/", response_class=HTMLResponse)
async def home():
    return """
    <h1>Hello, FastAPI</h1>
    <p>Try <a href="/items">/items</a> or the <a href="/docs">API docs</a>.</p>
    """


@app.get("/items")
async def list_items():
    return items


@app.get("/items/{item_id}")
async def get_item(item_id: int):
    if item_id not in items:
        raise HTTPException(status_code=404, detail="Item not found")
    return items[item_id]


@app.post("/items")
async def create_item(item: Item):
    item_id = len(items) + 1
    items[item_id] = item
    return {"id": item_id, **item.model_dump()}
`,
    },
    { path: "requirements.txt", content: "fastapi\n" },
  ],
};

export const django: LanguageDef = {
  ...PYTHON,
  slug: "django",
  name: "Django",
  icon: "Django",
  monogram: "Dj",
  color: "#44B78B",
  run: "gunicorn wsgi:application --reload --bind 0.0.0.0:8000",
  entry: "notes/views.py",
  starter: [
    {
      path: "notes/views.py",
      content: `from django.http import HttpResponse, JsonResponse
from django.shortcuts import redirect
from django.template import RequestContext, Template

from .models import Note

PAGE = """
<!DOCTYPE html>
<title>Django App</title>
<h1>Hello, Django</h1>
<ul>
  {% for note in notes %}
  <li>{{ note.title }}</li>
  {% endfor %}
</ul>
<form method="post" action="{% url 'add_note' %}">
  {% csrf_token %}
  <input name="title" placeholder="New note" required>
  <button>Add</button>
</form>
<p>JSON: <a href="{% url 'api_notes' %}">/api/notes/</a></p>
"""


def home(request):
    context = RequestContext(request, {"notes": Note.objects.all()})
    return HttpResponse(Template(PAGE).render(context))


def add_note(request):
    if request.method == "POST":
        Note.objects.create(title=request.POST["title"])
    return redirect("home")


def api_notes(request):
    return JsonResponse({"notes": list(Note.objects.values("id", "title"))})
`,
    },
    {
      path: "notes/models.py",
      content: `from django.db import models

# After a change here, press Ctrl+C in the Terminal and then Run.
# A field added later needs a default, for example default="".


class Note(models.Model):
    title = models.CharField(max_length=120)

    def __str__(self):
        return self.title
`,
    },
    { path: "notes/__init__.py", content: "" },
    { path: "notes/migrations/__init__.py", content: "" },
    {
      path: "notes/migrations/0001_initial.py",
      content: `from django.db import migrations, models


class Migration(migrations.Migration):
    initial = True

    dependencies = []

    operations = [
        migrations.CreateModel(
            name="Note",
            fields=[
                (
                    "id",
                    models.BigAutoField(
                        auto_created=True,
                        primary_key=True,
                        serialize=False,
                        verbose_name="ID",
                    ),
                ),
                ("title", models.CharField(max_length=120)),
            ],
        ),
    ]
`,
    },
    {
      path: "urls.py",
      content: `from django.urls import path

from notes import views

urlpatterns = [
    path("", views.home, name="home"),
    path("notes/add/", views.add_note, name="add_note"),
    path("api/notes/", views.api_notes, name="api_notes"),
]
`,
    },
    {
      path: "settings.py",
      content: `import os
from pathlib import Path

# Python in the browser always has an event loop, which Django's ORM refuses.
os.environ["DJANGO_ALLOW_ASYNC_UNSAFE"] = "1"

BASE_DIR = Path(__file__).resolve().parent
SECRET_KEY = "only-for-learning"
DEBUG = True
ALLOWED_HOSTS = ["*"]

INSTALLED_APPS = ["notes"]
MIDDLEWARE = [
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
]
ROOT_URLCONF = "urls"
TEMPLATES = [{"BACKEND": "django.template.backends.django.DjangoTemplates"}]

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": BASE_DIR / "db.sqlite3",
    }
}
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"
`,
    },
    {
      path: "wsgi.py",
      content: `import os

from django.apps import apps
from django.core.management import call_command
from django.core.wsgi import get_wsgi_application
from django.urls import clear_url_caches

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "settings")
starting = not apps.ready
application = get_wsgi_application()

if starting:
    # Run brings the database up to date with your models.
    try:
        call_command("makemigrations", interactive=False)
    except SystemExit:
        pass  # Django has printed what to change in the model
    call_command("migrate", run_syncdb=True, fake_initial=True, verbosity=0)
else:
    # Code was edited while the app runs: use the new views.
    clear_url_caches()
`,
    },
    {
      path: "manage.py",
      content: `import os
import sys

try:
    from django.core.management import execute_from_command_line
except ModuleNotFoundError:
    sys.exit("Install Django first: pip install -r requirements.txt")

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "settings")
execute_from_command_line(sys.argv)
`,
    },
    { path: "requirements.txt", content: "django==5.2.8\ntzdata\n" },
  ],
};
