const express = require('express');
const multer = require('multer');
const { google } = require('googleapis');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// Load the service account key JSON file
const keyPath = path.join(__dirname, 'service-account-key.json');
const keys = require(keyPath);

// Create an OAuth2 client with the loaded keys
const auth = new google.auth.GoogleAuth({
  credentials: keys,
  scopes: ['https://www.googleapis.com/auth/drive.file'],
});

const drive = google.drive({ version: 'v3', auth });

// Set up multer for file uploads
const upload = multer({ dest: 'uploads/' });

// Serve static files (HTML, CSS, JS)
app.use(express.static('public'));

app.use("/healthcheck", (req, res) => {
  res.status(200).send("ok");
});

// Handle file upload
app.post('/upload', upload.single('file'), async (req, res) => {
  try {
    const filePath = req.file.path;
    const fileName = req.file.originalname;

    const fileMetadata = {
      name: fileName,
      parents: ['1OIlJBImSZhIPhwc1ZPTKFY6pAWTmgiZB'], // Replace with your folder ID
    };
    const media = {
      body: fs.createReadStream(filePath),
    };

    const response = await drive.files.create({
      resource: fileMetadata,
      media: media,
      fields: 'id, name, webViewLink',
    });

    fs.unlinkSync(filePath); // Remove file from server after upload

    res.status(200).json({
      id: response.data.id,
      name: response.data.name,
      link: response.data.webViewLink,
    });
  } catch (error) {
    console.error('Error uploading file:', error);
    res.status(500).send('Error uploading file');
  }
});

// List uploaded videos
app.get('/api/videos', async (req, res) => {
  try {
    const response = await drive.files.list({
      q: `'1OIlJBImSZhIPhwc1ZPTKFY6pAWTmgiZB' in parents and mimeType contains 'video/'`, // Query for video files
      fields: 'files(id, name)',
    });

    const files = response.data.files;

    // Create an array of video objects with download links
    const videos = files.map(file => ({
      id: file.id,
      name: file.name,
      previewLink: `https://drive.google.com/file/d/${file.id}/preview`,
      downloadLink: `https://drive.google.com/uc?id=${file.id}&export=download` // Direct download link
    }));

    res.status(200).json(videos);
  } catch (error) {
    console.error('Error listing files:', error);
    res.status(500).send('Error listing files');
  }
});


//search algorithm

app.get('/search', async (req, res) => {
  try {
    const query = req.query.query || '';
    const page = parseInt(req.query.page) || 1;
    const pageSize = 10;

    // Tokenize the query into words
    const queryWords = query.toLowerCase().split(/\s+/);

    // Search query to Google Drive API
    const response = await drive.files.list({
      q: `mimeType contains 'video/' and '1OIlJBImSZhIPhwc1ZPTKFY6pAWTmgiZB' in parents`,
      fields: 'files(id, name)',
    });

    let files = response.data.files;

    // Enhanced Relevance Scoring
    files = files.map(file => {
      const fileNameLower = file.name.toLowerCase();
      // Count how many query words are present in the file name
      const wordMatches = queryWords.reduce((count, word) => {
        return count + (fileNameLower.includes(word) ? 1 : 0);
      }, 0);

      // Calculate relevance score (wordMatches can be weighted as needed)
      const relevanceScore = wordMatches / queryWords.length;

      return { ...file, relevanceScore };
    }).filter(file => file.relevanceScore > 0); // Filter out files with zero relevance score

    // Sort files by relevance score (higher score first)
    files = files.sort((a, b) => b.relevanceScore - a.relevanceScore);

    // Paginate results
    const paginatedResults = files.slice((page - 1) * pageSize, page * pageSize);

    res.send(`
      <!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Search Results</title>
  <link rel="stylesheet" href="styles.css">
  <style>
    /* Base styles */
    body {
      font-family: Arial, sans-serif;
      margin: 0;
      padding: 0;
    }

    .navbar {
      background-color: #333;
      overflow: hidden;
    }

    .navbar-container {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 14px 20px;
      color: #fff;
    }

    .navbar-brand {
      color: #FFDF00;
      text-decoration: none;
      font-size: 24px;
      font-family: 'Comic Sans MS', cursive;
    }

    .navbar-menu {
      list-style: none;
      display: flex;
      margin: 0;
      padding: 0;
      font-family: 'Lobster', cursive;
    }

    .navbar-link {
      color: #fff;
      text-decoration: none;
      font-size: 18px;
      margin-left: 20px;
    }

    .navbar-toggle {
      display: none;
      flex-direction: column;
      cursor: pointer;
    }

    .navbar-toggle .bar {
      height: 3px;
      width: 25px;
      background-color: #fff;
      margin: 4px 0;
    }

    h1 {
      background-color: #FDFD96;
      color: rgb(0, 0, 0);
      padding: 8px;
      font-family: 'comics sans MS';
      font-size: 20px;
      text-align: center;
      font-weight: 500;
    }

    #search-form {
      text-align: center;
      margin: 20px 0;
    }

    #search-query {
      width: 80%;
      max-width: 600px;
      padding: 10px;
      margin-right: 10px;
      border: 1px solid #ddd;
      border-radius: 4px;
    }

    #search-form button {
      padding: 10px 20px;
      background-color: rgb(246, 246, 0);
      border: none;
      border-radius: 4px;
      color: #000;
      cursor: pointer;
      font-size: 16px;
    }

    #search-form button:hover {
      background-color: #a5ae13;
    }

    #results {
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 0 10px;
    }

    .video {
      margin-bottom: 20px;
      text-align: center;
      width: 100%;
      max-width: 700px;
    }

    .video iframe {
      width: 100%;
      height: 340px;
      border: none;
    }

    .download-button {
      display: inline-block;
      padding: 10px 20px;
      background-color: green;
      color: white;
      text-decoration: none;
      border-radius: 5px;
      font-size: 16px;
      margin-top: 10px;
    }

    .download-button:hover {
      background-color: darkgreen;
    }

    #pagination {
      text-align: center;
      margin: 20px 0;
    }

    #pagination a {
      margin: 0 10px;
      text-decoration: none;
      color: #87CEEB;
      font-size: 16px;
    }

    #pagination a:hover {
      text-decoration: underline;
    }

    /* Responsive adjustments */
    @media (max-width: 768px) {
      .navbar-container {
        flex-direction: column;
        align-items: flex-start;
      }

      .navbar-menu {
        display: none;
        flex-direction: column;
        width: 100%;
        padding: 10px;
      }

      .navbar-toggle {
        display: flex;
      }

      .navbar-menu.active {
        display: flex;
      }

      #search-query {
        width: calc(100% - 22px); /* Full width minus padding and margin */
        margin-right: 0;
      }

      #search-form button {
        width: 100%;
      }
    }

    @media (max-width: 480px) {
      .navbar-brand {
        font-size: 20px;
      }

      .navbar-link {
        font-size: 16px;
      }

      .download-button {
        padding: 8px 16px;
        font-size: 14px;
      }

      #search-form button {
        font-size: 14px;
      }
    }
    /* Responsive adjustments for tablets and smaller screens */
@media (max-width: 768px) {
  .video {
    margin-bottom: 15px;
    max-width: 100%; /* Ensure video container uses full width */
    padding: 0 10px; /* Add padding for better spacing */
  }

  .video iframe {
    height: 250px; /* Adjust height for tablets */
  }
}

/* Responsive adjustments for mobile devices */
@media (max-width: 480px) {
  .video {
    margin-bottom: 10px;
    max-width: 100%; /* Ensure video container uses full width */
    padding: 0; /* Remove padding for very small screens */
  }

  .video iframe {
    height: 200px; /* Adjust height for mobile devices */
  }
}
    
  </style>
</head>
<body>
  <nav class="navbar">
    <div class="navbar-container">
      <a href="index.html" class="navbar-brand">TeluguMemes</a>
      <ul class="navbar-menu">
        <li class="navbar-item"><a href="index.html" class="navbar-link">Home</a></li>
        <li class="navbar-item"><a href="upload.html" class="navbar-link">Upload</a></li>
      </ul>
      <div class="navbar-toggle" id="mobile-menu">
        <span class="bar"></span>
        <span class="bar"></span>
        <span class="bar"></span>
      </div>
    </div>
  </nav>

  <h1>| 🫣Search Results🥱 |</h1>
  <form id="search-form" action="/search" method="get">
    <input type="text" name="query" id="search-query" value="${query}" placeholder="Search for videos" />
    <button type="submit">Search</button>
  </form>

  <div id="results">
    ${paginatedResults.length > 0 ? paginatedResults.map(file => `
      <div class="video">
        <h2>${file.name}</h2>
        <iframe src="https://drive.google.com/file/d/${file.id}/preview" frameborder="0" allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>
        <a href="https://drive.google.com/uc?id=${file.id}&export=download" class="download-button" download>Download</a>
      </div>
    `).join('') : '<p>No results found.</p>'}
  </div>

  <div id="pagination">
    ${page > 1 ? `<a href="/search?query=${encodeURIComponent(query)}&page=${page - 1}">Previous</a>` : ''}
    <a href="/search?query=${encodeURIComponent(query)}&page=${page + 1}">Next</a>
  </div>

  <script src="search.js"></script>
</body>
</html>

    `);
  } catch (error) {
    console.error('Error searching for videos:', error);
    res.status(500).send('Error searching for videos');
  }
});



// Start the server

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});