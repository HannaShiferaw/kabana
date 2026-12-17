# Kabana Pharmaceuticals — Import Demo

This is a demo I built for Kabana Pharmaceuticals, a drug importer in Ethiopia. It shows how import records and the company's own records can be organised in one place, so it is easier to see which medicines are imported most, which ones profit most, and what may be good to import next.

The demo has a dashboard, import records you can search and filter, an analysis of the most imported and most profitable medicines, a next-import suggestion with a score out of 100 and the reasons behind it, a page about Kabana itself with stock and expiry warnings, and a Data In page where records can be uploaded as a CSV or JSON file.

Everything in here is sample data that I invented for the demo. It is not real Kabana data and it is not real EFDA data, and the other importer names are made up too. The sample banner at the top of the page says this clearly, and it stays there on purpose.

For the real system, the company exports its EFDA records itself and uploads the file. Nobody ever shares an EFDA password. Profit also needs the company's own cost and sales records, because import records alone do not show profit. Uploaded files are only read in the browser for this demo — nothing is saved permanently yet. The real system will need a database, a login, and proper saving.

To run it on your computer, download or clone this repo, open the folder, and double-click index.html. It opens in your browser and works straight away, with no install. If you prefer a local server, open a terminal in the folder, run python -m http.server 8000, and then open http://localhost:8000 in your browser.

This is a private client project, so please keep it private and do not put real company records, real EFDA exports, passwords, or keys into this repo.
