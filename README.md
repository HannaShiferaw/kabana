# Kabana Pharmaceuticals Import System

This is the real system I am building for Kabana Pharmaceuticals, with a login and saved records. It shows what was imported most, what profited most, and a suggestion for what to import next, with reasons.

The numbers it starts with are sample data only, clearly marked on the page. They are not real Kabana or EFDA records. Real data comes in when the company exports its records and uploads the file in the Data In section. No password is ever shared with anyone. Profit needs the company's own cost and sales records, because import records alone do not show profit.

To run it on my computer I open the project folder in a terminal and type go run . and then open http://localhost:8080 in my browser. I stop the old program first with Ctrl+C if it is already running on that port.

For trying it, the demo logins are admin with password admin123, who can add, edit, delete and upload, and viewer with password viewer123, who can only look. These are demo passwords only. They must be changed before any real records go in, and the real passwords must never be written in this repo.

Records are saved in a database file called kabana-data.json next to the program, so they are still there after I stop and start it again. That file holds real client records once real data goes in, so it must stay private and must never be committed to GitHub. The repo itself must stay private too. I can download a backup of all records as a CSV file from the Import Records page, and I should keep that backup somewhere safe and private.
