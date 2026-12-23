import dns from 'dns';
dns.setServers(['8.8.8.8', '1.1.1.1']);
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { cloudinary, isConfigured } from '../config/cloudinary.config.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.join(__dirname, '../.env') });

const MONGO_URI = process.env.MONGO_URI || process.env.MONGODB_URI;

const IMAGE_MAP = [
  {
    match: /standard/i,
    label: 'Standard Room',
    file: 'C:/Users/LENOVO/.gemini/antigravity/brain/2fed9de2-38fc-4a20-bb20-95baebd5a32d/standard_room_interior_1798002384221.jpg',
  },
  {
    match: /deluxe/i,
    label: 'Deluxe Room',
    file: 'C:/Users/LENOVO/.gemini/antigravity/brain/2fed9de2-38fc-4a20-bb20-95baebd5a32d/deluxe_hotel_room_1798002382543.jpg',
  },
  {
    match: /executive/i,
    label: 'Executive Suite',
    file: 'C:/Users/LENOVO/.gemini/antigravity/brain/2fed9de2-38fc-4a20-bb20-95baebd5a32d/executive_hotel_suite_1798002384031.jpg',
  },
  {
    match: /penthouse/i,
    label: 'Penthouse Suite',
    file: 'C:/Users/LENOVO/.gemini/antigravity/brain/2fed9de2-38fc-4a20-bb20-95baebd5a32d/penthouse_suite_sunset_1798002383492.jpg',
  },
];

async function run() {
  if (!isConfigured) {
    throw new Error('Cloudinary is not configured in backend/.env');
  }
  if (!MONGO_URI) {
    throw new Error('MONGO_URI / MONGODB_URI is missing in backend/.env');
  }

  console.log('🔌 Connecting to MongoDB (hourstay_hms)...');
  await mongoose.connect(MONGO_URI, { dbName: 'hourstay_hms' });
  const db = mongoose.connection.db;
  console.log('✅ Connected to MongoDB.');

  const uploadedUrls = {};

  for (const item of IMAGE_MAP) {
    console.log(`☁️ Uploading ${item.label} to Cloudinary...`);
    const result = await cloudinary.uploader.upload(item.file, {
      folder: 'hourstay_hms_assets',
      resource_type: 'image',
      overwrite: true,
    });
    uploadedUrls[item.label] = result.secure_url;
    console.log(`   -> ${result.secure_url}`);
  }

  const roomsCollection = db.collection('rooms');
  const rooms = await roomsCollection.find({}).toArray();
  let updatedCount = 0;

  for (const room of rooms) {
    const cat = String(room.category || room.name || '');
    const entry = IMAGE_MAP.find((m) => m.match.test(cat));
    if (entry) {
      const url = uploadedUrls[entry.label];
      await roomsCollection.updateOne(
        { _id: room._id },
        { $set: { images: [url], updatedAt: new Date() } }
      );
      updatedCount++;
      console.log(`📝 Updated Room ${room.roomNumber} (${cat}) -> ${url}`);
    }
  }

  console.log(`🎉 Done! Updated ${updatedCount} rooms in MongoDB with new Cloudinary URLs.`);
  await mongoose.disconnect();
}

run().catch(async (err) => {
  console.error('❌ Error:', err.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
