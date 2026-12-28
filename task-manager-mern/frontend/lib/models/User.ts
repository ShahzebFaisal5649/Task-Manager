import bcrypt from 'bcryptjs';
import mongoose, { type InferSchemaType, type Model } from 'mongoose';

const schema = new mongoose.Schema(
    {
        name: { type: String, required: true, maxlength: 50 },
        email: { type: String, required: true, unique: true },
        password: { type: String, required: true, select: false },
    },
    { timestamps: true },
);

schema.pre('save', async function () {
    if (this.isModified('password')) this.password = await bcrypt.hash(this.password, 10);
});

type User = InferSchemaType<typeof schema>;

export default (mongoose.models.User as Model<User>) || mongoose.model('User', schema);
