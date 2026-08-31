import hashlib
import os
import socket

from cryptography.fernet import Fernet

SERVER_HOST = "127.0.0.1"
SERVER_PORT = 9999
CHUNK_SIZE = 128
SECRET_KEY = "51GllHUucTFQmYZDV5OFOIBU33DB_jC7on3L91PEC88="


def hash_data(data_value):
    """Create a SHA-256 hash so we can compare file content safely."""
    if isinstance(data_value, str):
        return hashlib.sha256(data_value.encode("utf-8")).hexdigest()
    if isinstance(data_value, bytes):
        return hashlib.sha256(data_value).hexdigest()
    raise ValueError("Only string and bytes values are supported.")


def create_merkle_root(data_blocks):
    """Build a simple Merkle root from the file blocks."""
    if not data_blocks:
        return None

    updated_blocks = list(data_blocks)
    if len(updated_blocks) % 2 != 0:
        updated_blocks.append(updated_blocks[-1])

    hashed_blocks = [hash_data(block) for block in updated_blocks]

    while len(hashed_blocks) > 1:
        if len(hashed_blocks) % 2 != 0:
            hashed_blocks.append(hashed_blocks[-1])

        next_level = []
        for index in range(0, len(hashed_blocks), 2):
            combined_hash = hash_data(hashed_blocks[index].encode() + hashed_blocks[index + 1].encode())
            next_level.append(combined_hash)
        hashed_blocks = next_level

    return hashed_blocks[0]


def encrypt_file(file_data, key_value):
    """Encrypt file bytes using the Fernet key."""
    cipher = Fernet(key_value)
    return cipher.encrypt(file_data)


def decrypt_file(encrypted_data, key_value):
    """Decrypt file bytes using the same Fernet key."""
    cipher = Fernet(key_value)
    return cipher.decrypt(encrypted_data)


def show_menu():
    """Show the options for the user."""
    print("\n1. Upload file to server")
    print("2. Download file from server")
    return input("Choose an option (1 or 2): ").strip()


def connect_to_server():
    """Create and return a TCP client socket."""
    client_socket = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    client_socket.connect((SERVER_HOST, SERVER_PORT))
    return client_socket


def send_file(connection, file_path):
    """Send a file to the server and keep the transfer simple."""
    if not os.path.exists(file_path):
        print("File not found. Please check the path and try again.")
        return

    file_name = os.path.basename(file_path)
    file_data = open(file_path, "rb").read()
    encrypted_file_data = encrypt_file(file_data, SECRET_KEY.encode("utf-8"))

    padded_name_length = str(len(file_name)).zfill(3)
    connection.send(padded_name_length.encode("utf-8"))
    connection.send(file_name.encode("utf-8"))

    for index in range(0, len(encrypted_file_data), CHUNK_SIZE):
        connection.send(encrypted_file_data[index:index + CHUNK_SIZE])

    print(f"File '{file_name}' uploaded successfully.")


def download_file(connection):
    """Download a file from the server and save it locally."""
    file_list_length = int(connection.recv(15).decode("utf-8"))
    file_list_data = connection.recv(file_list_length).decode("utf-8")

    print("\nAvailable files on the server:")
    print(file_list_data)

    selected_file = input("Enter the file name to download: ").strip()
    file_name_length = str(len(selected_file)).zfill(3)
    connection.send(file_name_length.encode("utf-8"))
    connection.send(selected_file.encode("utf-8"))

    file_size = int(connection.recv(15).decode("utf-8"))
    received_data = b""

    if file_size > 0:
        remaining_size = file_size
        while remaining_size > 0:
            chunk = connection.recv(CHUNK_SIZE)
            if not chunk:
                break
            received_data += chunk
            remaining_size -= len(chunk)

        original_file_data = decrypt_file(received_data, SECRET_KEY.encode("utf-8"))

        with open(selected_file, "wb") as file_handle:
            file_handle.write(original_file_data)

        print(f"File '{selected_file}' downloaded successfully.")
    else:
        print(f"File '{selected_file}' was not found on the server.")


def start_client():
    """Main flow for the client application."""
    connection = connect_to_server()
    user_choice = show_menu()
    connection.send(user_choice.encode("utf-8"))

    if user_choice == "1":
        file_path = input("Enter the full path of the file to upload: ").strip()
        send_file(connection, file_path)
    elif user_choice == "2":
        download_file(connection)
    else:
        print("Invalid option selected.")

    connection.close()


if __name__ == "__main__":
    start_client()