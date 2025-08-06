const express = require('express');
const fs = require('fs');

const router = express.Router();

module.exports = (upload, drive) => {
  // Handle file upload
  router.post('/upload', upload.single('file'), async (req, res) => {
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
        embedLink: `https://drive.google.com/file/d/${response.data.id}/preview`, // Generate embed link
      });
    } catch (error) {
      console.error('Error uploading file:', error);
      res.status(500).send('Error uploading file');
    }
  });

  // List uploaded files
  router.get('/files', async (req, res) => {
    try {
      const response = await drive.files.list({
        q: `'1OIlJBImSZhIPhwc1ZPTKFY6pAWTmgiZB' in parents`,
        fields: 'files(id, name, webViewLink)',
      });

      res.status(200).json(response.data.files);
    } catch (error) {
      console.error('Error listing files:', error);
      res.status(500).send('Error listing files');
    }
  });

  return router;
};
