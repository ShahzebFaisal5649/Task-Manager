import mongoose from 'mongoose';

const cache = globalThis as unknown as { mongoosePromise?: Promise<typeof mongoose> };

export default async function connectDB() {
    const uri = process.env.MONGODB_URI;
    if (!uri) throw new Error('MONGODB_URI is not set');

    cache.mongoosePromise ??= mongoose.connect(uri, { bufferCommands: false }).catch((error) => {
        cache.mongoosePromise = undefined;
        throw error;
    });
    return cache.mongoosePromise;
}
