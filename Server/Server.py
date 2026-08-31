import os
import socket

SERVER_HOST = "127.0.0.1"
SERVER_PORT = 9999
CHUNK_SIZE = 128


def receive_exactly(connection, length):
    """Receive exactly the required number of bytes from the client."""
    data = b""
    while len(data) < length:
        chunk = connection.recv(length - len(data))
        if not chunk:
            break
        data += chunk
    return data


def handle_upload(connection):
    """Receive a file from a client and save it in the server folder."""
    file_name_length = int(receive_exactly(connection, 3).decode("utf-8"))
    file_name = receive_exactly(connection, file_name_length).decode("utf-8")

    file_data = b""
    while True:
        chunk = connection.recv(CHUNK_SIZE)
        if not chunk:
            break
        file_data += chunk

    with open(file_name, "wb") as file_handle:
        file_handle.write(file_data)

    print(f"File '{file_name}' saved on the server.")


def handle_download(connection):
    """Send the list of files and then a selected file to the client."""
    available_files = [filename for filename in sorted(os.listdir()) if os.path.isfile(filename)]
    file_list_text = "\n".join(available_files)

    connection.send(str(len(file_list_text)).zfill(15).encode("utf-8"))
    connection.send(file_list_text.encode("utf-8"))

    file_name_length = int(receive_exactly(connection, 3).decode("utf-8"))
    selected_file = receive_exactly(connection, file_name_length).decode("utf-8")

    if os.path.exists(selected_file):
        file_size = os.path.getsize(selected_file)
        connection.send(str(file_size).zfill(15).encode("utf-8"))

        with open(selected_file, "rb") as file_handle:
            while True:
                chunk = file_handle.read(CHUNK_SIZE)
                if not chunk:
                    break
                connection.send(chunk)

        print(f"File '{selected_file}' was sent to the client.")
    else:
        connection.send(str(0).zfill(15).encode("utf-8"))
        print(f"The client asked for '{selected_file}', but it does not exist.")


def start_server():
    """Keep the server alive and respond to client requests."""
    server_socket = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    server_socket.bind((SERVER_HOST, SERVER_PORT))
    server_socket.listen(5)
    print(f"Server is running on {SERVER_HOST}:{SERVER_PORT}")

    while True:
        client_socket, client_address = server_socket.accept()
        print(f"Connection received from {client_address}")

        try:
            user_choice = client_socket.recv(1).decode("utf-8").strip()
            if user_choice == "1":
                handle_upload(client_socket)
            elif user_choice == "2":
                handle_download(client_socket)
            else:
                print("Invalid option received from the client.")
        finally:
            client_socket.close()


if __name__ == "__main__":
    start_server()