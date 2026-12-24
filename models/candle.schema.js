import { Schema } from "mongoose";
import mongoosePaginate from "mongoose-paginate-v2";

const candleSchema = new Schema(
    {
        index: {
            type: Number,
            required: true,
            min: 0,
        },

        open: {
            type: Number,
            required: true,
        },

        high: {
            type: Number,
            required: true,
        },

        low: {
            type: Number,
            required: true,
        },

        close: {
            type: Number,
            required: true,
        },

        value: {
            type: Number,
            default: 0,
        },

        time: {
            type: Number,
            required: true,
        },

        formattedTime: {
            type: String,
            required: true,
        },
    },
    {
        timestamps: true,
    }
);

// One candle per opening time, so overlapping runs cannot store duplicates. The
// explicit name avoids a clash with the older non-unique "time_1" index.
candleSchema.index({ time: 1 }, { unique: true, name: "time_unique" });

candleSchema.plugin(mongoosePaginate);

export default candleSchema;
