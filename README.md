# SecureFileTransfer

A deployable local secure file transfer app built with Python and a React + TypeScript frontend.

## Overview

This project demonstrates a real file-transfer flow that combines:

- browser upload from the frontend
- secure storage on the backend
- Fernet encryption for file content
- SHA-256 hashing for integrity verification
- unique metadata-based file tracking so multiple files can be managed cleanly

The goal is to keep the app understandable for beginners while still following a proper project structure for a real application.

## Why encryption matters

When files move across a network, they can be intercepted or altered if they are not protected. Encryption keeps the content unreadable without the correct key, while hashing ensures the content has not changed unexpectedly.

This matters for:

- secure file sharing
- internal business document exchange
- trusted uploads and downloads
- cybersecurity learning and demos

## Proper app structure

```text
SecureFileTransfer/
├── .vscode/
│   └── launch.json
├── Client/
│   └── Client.py
├── Server/
│   ├── secure_api_server.py
│   ├── Server.py
│   ├── uploaded_files/
│   └── file_registry.json
├── frontend/
│   ├── src/
│   ├── package.json
│   └── vite.config.ts
├── tests/
│   └── test_secure_api_server.py
├── .env.example
├── .gitignore
├── README.md
├── requirements.txt
└── .venv/
```

## Configuration

This project uses environment variables for secrets.

Create a local `.env` file based on `.env.example`:

```bash
copy .env.example .env
```

Then update the values as needed.

The app reads the encryption key from `FERNET_KEY` and keeps it out of the repository.

## Run it from VS Code

Open the project in VS Code and use Run and Debug.

Choose:

- Run Secure File Transfer

This launches:

- the Python API server
- the frontend app

## Start manually

### 1) Install Python dependencies

```bash
python -m pip install -r requirements.txt
```

### 2) Start the backend

```bash
cd Server
python secure_api_server.py
```

### 3) Start the frontend

```bash
cd frontend
npm install
npm run dev -- --host 0.0.0.0
```

## Local usage

1. Start the backend.
2. Start the frontend.
3. Open the Vite URL shown in the terminal.
4. Select a file and upload it.
5. The server stores the file with a unique ID and metadata.
6. Refresh the vault and download the same file later by its record.

## Key design decisions

- Each upload gets a unique file ID.
- Filenames are treated as display names, not the only identifier.
- SHA-256 is used to verify content integrity.
- The encryption key lives in `.env` rather than in source code.

## Notes

- This is designed for local deployment and demo use.
- It follows a more realistic app structure than a simple prototype.
- For production, store secrets in a proper secret manager and move file storage to a cloud or managed service.

## Next steps

- add user accounts
- add per-user vaults
- connect to a real database
- move uploaded files to cloud storage
- add authentication and access control
