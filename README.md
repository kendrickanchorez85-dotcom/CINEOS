# CineOS — Cinema Ticket Booking System

## 1. Project Overview

CineOS is a web-based Cinema Ticket Booking System integrated with a simulated Operating System environment. It allows customers to browse movies, select screening schedules, reserve seats, and generate digital tickets.

The system also demonstrates basic Operating System concepts, including process management, thread management, kernel operations, and CPU scheduling, through a cinema-based scenario.

## 2. Technologies Used

- HTML5 — Provides the structure of the application.
- CSS3 — Handles the layout, styling, and responsive design.
- JavaScript — Manages application functions and Operating System simulation.
- LocalStorage — Stores booking and simulation data locally in the browser.
-

3. System Requirements

To run CineOS, the following are recommended:

- Windows, macOS, or Linux computer
- Google Chrome or another modern web browser
- Visual Studio Code (recommended)
- Live Server extension for Visual Studio Code (recommended)

No Node.js installation or database server is required for the basic application.

4. Project Structure

The project contains the following main components:

- `index.html` — Main application entry point.
- CSS files — Application styling and responsive layout.
- JavaScript files — Cinema booking functions and OS simulation logic.
- Images folder — Movie posters and other visual assets.
- Task Manager — Process management and CPU scheduling interface.
- System Monitor — Displays simulated system resource information.
- Kernel Console — Displays kernel logs and system activities.

5. Installation and Setup

1. Download or extract the CineOS project folder.
2. Open Visual Studio Code.
3. Select File → Open Folder.
4. Choose the extracted CineOS project folder.
5. Make sure the Live Server extension is installed.

## 6. Running the Application

### Using Visual Studio Code Live Server

1. Open `index.html` in Visual Studio Code.
2. Right-click inside the file.
3. Select **Open with Live Server**.
4. The application will open in your default browser.


 7. Dependencies and Frameworks

CineOS primarily uses native HTML, CSS, and JavaScript.

Chart.js is used for data visualization. Its exact version depends on the library reference included in the project.

There is no separate backend framework, database server, or Node.js package installation required for the basic application.

8. Data Storage

CineOS uses the browser's LocalStorage to store booking information and selected simulation data.

Stored records are limited to the browser profile and device being used. Data is not automatically synchronized across different browsers or devices.

9. Deployment Information

CineOS can be executed locally through a browser using Live Server or Python's built-in HTTP server.

It can also be deployed using a static website hosting service, provided that all required project files and relative paths are preserved.

No backend environment variables or database credentials are required.

10. System Limitations

- CineOS is an educational simulation and does not function as a real Operating System.
- CPU scheduling and I/O operations are simulated.
- The system does not use a real cinema payment gateway.
- Booking records are stored locally using browser LocalStorage.
- Clearing browser data may remove locally stored application records.

11. Project Purpose

CineOS was developed as an educational project to demonstrate the relationship between a practical web application and fundamental Operating System concepts through an interactive cinema ticket booking scenario.
