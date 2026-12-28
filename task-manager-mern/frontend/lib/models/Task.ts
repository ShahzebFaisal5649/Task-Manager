import mongoose, { type InferSchemaType, type Model } from 'mongoose';
import { PRIORITIES, STATUSES } from '../types';

const schema = new mongoose.Schema(
    {
        title: { type: String, required: true, maxlength: 200 },
        description: { type: String, maxlength: 1000, default: '' },
        status: { type: String, enum: STATUSES, default: 'todo' },
        priority: { type: String, enum: PRIORITIES, default: 'medium' },
        dueDate: { type: Date, default: null },
        tags: { type: [String], default: [] },
        subtasks: {
            type: [{ _id: false, title: { type: String, required: true }, completed: { type: Boolean, default: false } }],
            default: [],
        },
        project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
        owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
        order: { type: Number, default: 0 },
    },
    {
        timestamps: true,
        toJSON: {
            // Due dates are calendar days: send them as YYYY-MM-DD so no time zone can shift them.
            transform: (_doc, ret: Record<string, unknown>) => {
                if (ret.dueDate instanceof Date) ret.dueDate = ret.dueDate.toISOString().slice(0, 10);
                return ret;
            },
        },
    },
);

type Task = InferSchemaType<typeof schema>;

export default (mongoose.models.Task as Model<Task>) || mongoose.model('Task', schema);
