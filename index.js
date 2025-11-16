const express = require('express');
const Mux = require('@mux/mux-node');
const cors = require('cors');
require('dotenv').config();

const MUX_TOKEN_ID = process.env.MUX_TOKEN_ID;
const MUX_TOKEN_SECRET = process.env.MUX_TOKEN_SECRET;

if (!MUX_TOKEN_ID || !MUX_TOKEN_SECRET) {
    console.error("Error: MUX_TOKEN_ID and MUX_TOKEN_SECRET environment variables must be set.");
    process.exit(1);
}

// --- 2. Initialize the Mux Client ---
const mux = new Mux(MUX_TOKEN_ID, MUX_TOKEN_SECRET);
const app = express();
const port = 8080;

// --- 3. Set up CORS ---
// We'll allow requests from our frontend, which we'll run on port 5500
const corsOptions = {
    origin: 'http://localhost:3000'
};
app.use(cors(corsOptions));
app.use(express.json());

// --- 4. Create the API Endpoint ---
// This is the endpoint our frontend will call
app.post('/create-upload-link', async (req, res) => {
    console.log('Request received to create an upload link...');

    try {
        const upload = await mux.video.uploads.create({
            // This is a crucial setting!
            // It allows the browser (from localhost:5500) to upload directly to Mux.
            cors_origin: 'http://localhost:3000',

            // Tell Mux what to do with the video after it's uploaded.
            // 'public' playback_policy means it's playable by default.
            new_asset_settings: {
                playback_policy: ['public']
            }
        });

        console.log('Mux upload link created:', upload.url);

        // Send the one-time-use upload URL back to the frontend
        res.json({ uploadUrl: upload.url, uploadId: upload.id });

    } catch (error) {
        console.error('Error creating upload link:', error);
        res.status(500).json({ error: 'Could not create upload link.' });
    }
});


app.get('/get-final-link', async (req, res) => {
    const { uploadId } = req.query;

    console.log(`Checking status for uploadId: ${uploadId}`);

    if (!uploadId) {
        return res.status(400).json({ error: 'Missing uploadId query parameter' });
    }

    try {
        // Get the upload object from Mux
        // 🚨 FIX HERE: Assuming 'mux' client has 'uploads' property directly
        const upload = await mux.uploads.get(uploadId);

        if (upload.status === 'asset_created' && upload.asset_id) {
            // The asset is ready. Get its playback ID.
            // 🚨 FIX HERE: Assuming 'mux' client has 'assets' property directly
            const asset = await mux.assets.get(upload.asset_id);

            const playbackId = asset.playback_ids[0].id;
            const finalUrl = `https://stream.mux.com/${playbackId}.m3u8`;

            res.json({
                status: 'ready',
                url: finalUrl
            });
        } else if (upload.status === 'errored') {
            res.json({
                status: 'error',
                message: upload.error?.message || 'Upload failed'
            });
        } else {
            // Still processing (e.g., 'pending', 'waiting')
            res.json({
                status: 'processing'
            });
        }
    } catch (error) {
        console.error('Error checking upload status:', error);
        res.status(500).json({ error: 'Could not check upload status.' });
    }
});

app.listen(port, () => {
    console.log(`Node.js backend listening at http://localhost:${port}`);
});