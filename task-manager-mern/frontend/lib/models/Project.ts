import mongoose, { type InferSchemaType, type Model } from 'mongoose';

const schema = new mongoose.Schema(
    {
        name: { type: String, required: true, maxlength: 100 },
        description: { type: String, maxlength: 500, default: '' },
        color: { type: String, default: '#2341a8' },
        owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
        /** Bumped on every change to the board; live listeners watch it. */
        version: { type: Number, default: 0 },
    },
    { timestamps: true },
);

type Project = InferSchemaType<typeof schema>;

export default (mongoose.models.Project as Model<Project>) || mongoose.model('Project', schema);
