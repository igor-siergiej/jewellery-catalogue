import type { MongoDbConnection } from '@imapps/api-utils';
import type { Design, Sale } from '@jewellery-catalogue/types';

import { CollectionNames, type Collections } from '../../dependencies/types';
import { decodeHtmlEntities, undoDoubleEscapedEntities } from '../../utils/html-entities';

const DECODE_ETSY_ENTITIES = 'decode-etsy-entities';

// Text imported from Etsy before the client decoded it. Only designs tied to an Etsy listing can hold it.
export const decodedDesignFields = (design: Design): Partial<Design> => {
    const fields: Partial<Design> = {};
    const name = decodeHtmlEntities(design.name);
    const description = undoDoubleEscapedEntities(design.description);

    const variationGroups = design.variationGroups?.map((group) => ({
        ...group,
        name: decodeHtmlEntities(group.name),
    }));

    if (name !== design.name) fields.name = name;

    if (description !== design.description) fields.description = description;

    if (variationGroups?.some((group, index) => group.name !== design.variationGroups![index]!.name)) {
        fields.variationGroups = variationGroups;
    }

    return fields;
};

export const decodedSaleFields = (sale: Sale): Partial<Sale> => {
    const fields: Partial<Sale> = {};
    const title = decodeHtmlEntities(sale.title);

    if (title !== sale.title) fields.title = title;

    if (sale.variationLabel !== undefined) {
        const variationLabel = decodeHtmlEntities(sale.variationLabel);

        if (variationLabel !== sale.variationLabel) fields.variationLabel = variationLabel;
    }

    return fields;
};

// One-off data fixes, each run once and then recorded so a later start leaves the data alone.
export const runMigrations = async (
    db: MongoDbConnection<Collections>
): Promise<{ designs: number; sales: number }> => {
    const migrations = db.getCollection(CollectionNames.Migrations);

    if (await migrations.findOne({ id: DECODE_ETSY_ENTITIES })) return { designs: 0, sales: 0 };

    let designs = 0;
    let sales = 0;

    const designCollection = db.getCollection(CollectionNames.Designs);

    for await (const design of designCollection.find({ 'etsy.listingId': { $exists: true } })) {
        const fields = decodedDesignFields(design);

        if (Object.keys(fields).length === 0) continue;

        await designCollection.updateOne({ _id: design._id }, { $set: fields });
        designs += 1;
    }

    const saleCollection = db.getCollection(CollectionNames.Sales);

    for await (const sale of saleCollection.find({})) {
        const fields = decodedSaleFields(sale);

        if (Object.keys(fields).length === 0) continue;

        await saleCollection.updateOne({ _id: sale._id }, { $set: fields });
        sales += 1;
    }

    await migrations.insertOne({ id: DECODE_ETSY_ENTITIES, ranAt: new Date() });

    return { designs, sales };
};
