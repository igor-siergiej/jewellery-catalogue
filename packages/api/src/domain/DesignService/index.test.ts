import { beforeEach, describe, expect, it, jest, mock } from 'bun:test';

import type { Logger } from '@imapps/api-utils';
import type { Chain, Design, RequiredMaterial, UploadDesign, Wire } from '@jewellery-catalogue/types';
import { MaterialType, METAL_TYPE, WIRE_TYPE } from '@jewellery-catalogue/types';

import type { DesignRepository } from '../DesignRepository';
import type { IdGenerator } from '../IdGenerator';
import type { ImageService } from '../ImageService';
import type { MaterialRepository } from '../MaterialRepository';
import { DesignService } from './index';

const mockDesignRepo = {
    getById: mock(),
    getByIdAndUserId: mock(),
    insert: mock(),
    update: mock(),
    delete: mock(),
    getAll: mock(),
};

const mockImageService = {
    uploadImage: mock(),
    getImage: mock(),
    deleteImage: mock(),
};

const mockIdGenerator = {
    generate: mock(),
};

const mockMaterialRepo = {
    getById: mock(),
    getByIdAndUserId: mock(),
    getByUserId: mock(),
    getAll: mock(),
    insert: mock(),
    update: mock(),
    delete: mock(),
};

const mockLogger = {
    info: mock(),
    warn: mock(),
    error: mock(),
    debug: mock(),
};

describe('DesignService', () => {
    let service: DesignService;

    beforeEach(() => {
        jest.clearAllMocks();
        service = new DesignService(
            mockDesignRepo as unknown as DesignRepository,
            mockImageService as unknown as ImageService,
            mockIdGenerator as unknown as IdGenerator,
            mockMaterialRepo as unknown as MaterialRepository,
            mockLogger as unknown as Logger
        );
    });

    describe('getDesign', () => {
        it('should return design for valid ID', async () => {
            const designId = 'design-123';
            const userId = 'user-123';

            const mockDesign: Design = {
                id: designId,
                userId,
                name: 'Test Design',
                description: 'Test description',
                timeRequired: '45',
                totalMaterialCosts: 20.0,
                sellingPrice: 35.0,
                imageIds: ['image-123'],
                materials: [],
                dateAdded: new Date('2025-01-01'),
            };

            mockDesignRepo.getByIdAndUserId.mockResolvedValue(mockDesign);

            const result = await service.getDesign(designId, userId);

            expect(mockDesignRepo.getByIdAndUserId).toHaveBeenCalledWith(designId, userId);
            expect(result).toEqual(mockDesign);
        });

        it('should throw error when user does not own the design', async () => {
            const designId = 'design-123';
            const userId = 'user-123';
            const wrongUserId = 'wrong-user';

            const _mockDesign: Design = {
                id: designId,
                name: 'Test Design',
                description: 'Test description',
                timeRequired: '45',
                userId: wrongUserId,
                totalMaterialCosts: 20.0,
                sellingPrice: 35.0,
                imageIds: ['image-123'],
                materials: [],
                dateAdded: new Date('2025-01-01'),
            };

            mockDesignRepo.getByIdAndUserId.mockResolvedValue(null);

            await expect(service.getDesign(designId, userId)).rejects.toMatchObject({
                message: 'Design not found',
                status: 404,
            });
        });

        it('should throw error for empty design ID', async () => {
            await expect(service.getDesign('', 'user-123')).rejects.toMatchObject({
                message: 'Design ID is required',
                status: 400,
            });

            expect(mockDesignRepo.getByIdAndUserId).not.toHaveBeenCalled();
        });

        it('should throw error when design not found', async () => {
            const designId = 'non-existent';
            const userId = 'user-123';

            mockDesignRepo.getByIdAndUserId.mockResolvedValue(null);

            await expect(service.getDesign(designId, userId)).rejects.toMatchObject({
                message: 'Design not found',
                status: 404,
            });

            expect(mockDesignRepo.getByIdAndUserId).toHaveBeenCalledWith(designId, userId);
        });
    });

    describe('addDesign', () => {
        const userId = 'user-123';

        const mockDesignData: UploadDesign = {
            name: 'New Design',
            description: 'New design description',
            timeRequired: '6',
            totalMaterialCosts: 30.0,
            sellingPrice: 50.0,
            materials: [],
        };

        const mockImageBuffer = Buffer.from('image data');
        const mockContentType = 'image/jpeg';
        const mockImageBuffers = [{ buffer: mockImageBuffer, contentType: mockContentType }];

        beforeEach(() => {
            mockIdGenerator.generate.mockReturnValueOnce('design-id-123').mockReturnValueOnce('image-id-123');
        });

        it('should add design successfully', async () => {
            mockImageService.uploadImage.mockResolvedValue(undefined);
            mockDesignRepo.insert.mockResolvedValue(undefined);

            const result = await service.addDesign(mockDesignData, mockImageBuffers, [], [], [], userId);

            expect(mockImageService.uploadImage).toHaveBeenCalledWith('image-id-123', mockImageBuffer, mockContentType);
            expect(mockDesignRepo.insert).toHaveBeenCalledWith(
                expect.objectContaining({
                    id: 'design-id-123',
                    userId,
                    name: 'New Design',
                    description: 'New design description',
                    timeRequired: '6',
                    totalMaterialCosts: 30.0,
                    sellingPrice: 50.0,
                    imageIds: ['image-id-123'],
                    materials: [],
                    dateAdded: expect.any(Date),
                })
            );
            expect(result.id).toBe('design-id-123');
            expect(result.dateAdded).toBeInstanceOf(Date);
            expect(result.favourite).toBe(false);
        });

        it('should add a design with no images', async () => {
            mockIdGenerator.generate.mockReset();
            mockIdGenerator.generate.mockReturnValueOnce('design-id-123');
            mockDesignRepo.insert.mockResolvedValue(undefined);

            const result = await service.addDesign(mockDesignData, [], [], [], [], userId);

            expect(mockImageService.uploadImage).not.toHaveBeenCalled();
            expect(mockDesignRepo.insert).toHaveBeenCalledWith(expect.objectContaining({ imageIds: [] }));
            expect(result.imageIds).toEqual([]);
        });

        it('should parse materials from string', async () => {
            const materials: Array<RequiredMaterial> = [
                { materialId: 'material-1', quantity: 2 },
                { materialId: 'material-2', quantity: 1 },
            ];

            const designDataWithStringMaterials = {
                ...mockDesignData,
                materials: JSON.stringify(materials),
            };

            mockImageService.uploadImage.mockResolvedValue(undefined);
            mockDesignRepo.insert.mockResolvedValue(undefined);

            const result = await service.addDesign(designDataWithStringMaterials, mockImageBuffers, [], [], [], userId);

            expect(result.materials).toEqual(materials);
        });

        it('should handle materials as array directly', async () => {
            const materials: Array<RequiredMaterial> = [{ materialId: 'material-3', quantity: 3 }];

            const designDataWithArrayMaterials = {
                ...mockDesignData,
                materials,
            };

            mockImageService.uploadImage.mockResolvedValue(undefined);
            mockDesignRepo.insert.mockResolvedValue(undefined);

            const result = await service.addDesign(designDataWithArrayMaterials, mockImageBuffers, [], [], [], userId);

            expect(result.materials).toEqual(materials);
        });

        it('should throw error for invalid materials JSON', async () => {
            const designDataWithInvalidMaterials = {
                ...mockDesignData,
                materials: 'invalid json',
            };

            await expect(
                service.addDesign(designDataWithInvalidMaterials, mockImageBuffers, [], [], [], userId)
            ).rejects.toMatchObject({
                message: 'Invalid materials format',
                status: 400,
            });

            expect(mockImageService.uploadImage).toHaveBeenCalled();
        });

        it('should propagate image service errors', async () => {
            mockImageService.uploadImage.mockRejectedValue(new Error('Upload failed'));

            await expect(service.addDesign(mockDesignData, mockImageBuffers, [], [], [], userId)).rejects.toThrow(
                'Upload failed'
            );

            expect(mockDesignRepo.insert).not.toHaveBeenCalled();
        });
    });

    describe('addDesign — prices', () => {
        it('stores the selling price and the suggested price it was created with', async () => {
            mockDesignRepo.insert.mockResolvedValue(undefined);

            const result = await service.addDesign(
                {
                    name: 'Ring',
                    description: '',
                    timeRequired: '01:00',
                    materials: '[]',
                    totalMaterialCosts: 4,
                    sellingPrice: 15,
                    suggestedPrice: 18.4,
                } as never,
                [],
                [],
                [],
                [],
                'user-1'
            );

            expect(result).toMatchObject({ sellingPrice: 15, suggestedPrice: 18.4 });
            expect(mockDesignRepo.insert).toHaveBeenCalledWith(
                expect.objectContaining({ sellingPrice: 15, suggestedPrice: 18.4 })
            );
        });

        it('stores no suggested price key when none was given, so it is never saved as null', async () => {
            mockDesignRepo.insert.mockResolvedValue(undefined);

            await service.addDesign(
                {
                    name: 'Ring',
                    description: '',
                    timeRequired: '01:00',
                    materials: '[]',
                    totalMaterialCosts: 4,
                    sellingPrice: 15,
                } as never,
                [],
                [],
                [],
                [],
                'user-1'
            );

            expect(mockDesignRepo.insert.mock.calls[0]![0]).not.toHaveProperty('suggestedPrice');
        });
    });

    describe('addDesign — maker docs', () => {
        it('uploads diagram images separately from product images and stores both id lists plus makingNotes', async () => {
            mockIdGenerator.generate
                .mockReturnValueOnce('design-1')
                .mockReturnValueOnce('product-img-1')
                .mockReturnValueOnce('diagram-img-1');
            mockImageService.uploadImage.mockResolvedValue(undefined);

            const designData = {
                name: 'Test',
                description: 'desc',
                timeRequired: '01:00',
                materials: JSON.stringify([]),
                totalMaterialCosts: 10,
                sellingPrice: 20,
                image: undefined,
                makingNotes: 'Solder the clasp before adding the chain.',
            } as any;

            const result = await service.addDesign(
                designData,
                [{ buffer: Buffer.from('product'), contentType: 'image/png' }],
                [],
                [{ buffer: Buffer.from('diagram'), contentType: 'image/png' }],
                [],
                'user-1'
            );

            expect(result.imageIds).toEqual(['product-img-1']);
            expect(result.diagramImageIds).toEqual(['diagram-img-1']);
            expect(result.makingNotes).toBe('Solder the clasp before adding the chain.');
            expect(mockImageService.uploadImage).toHaveBeenCalledTimes(2);
        });

        it('defaults makingNotes to empty string and diagramImageIds to empty array when omitted', async () => {
            mockIdGenerator.generate.mockReturnValueOnce('design-2');

            const designData = {
                name: 'Test',
                description: 'desc',
                timeRequired: '01:00',
                materials: JSON.stringify([]),
                totalMaterialCosts: 10,
                sellingPrice: 20,
                image: undefined,
            } as any;

            const result = await service.addDesign(designData, [], [], [], [], 'user-1');

            expect(result.diagramImageIds).toEqual([]);
            expect(result.makingNotes).toBe('');
        });
    });

    describe('updateDesign', () => {
        const designId = 'design-123';
        const userId = 'user-123';

        const existingDesign: Design = {
            id: designId,
            userId,
            name: 'Existing Design',
            description: 'Existing description',
            timeRequired: '30',
            totalMaterialCosts: 15.0,
            sellingPrice: 25.0,
            imageIds: ['image-123'],
            materials: [],
            dateAdded: new Date('2025-01-01'),
        };

        it('should update design successfully', async () => {
            const updates = { name: 'Updated Design', sellingPrice: 30.0 };
            const expectedUpdated = { ...existingDesign, ...updates };

            mockDesignRepo.getByIdAndUserId.mockResolvedValue(existingDesign);
            mockDesignRepo.update.mockResolvedValue(undefined);

            const result = await service.updateDesign(designId, updates, userId);

            expect(mockDesignRepo.getByIdAndUserId).toHaveBeenCalledWith(designId, userId);
            expect(mockDesignRepo.update).toHaveBeenCalledWith(designId, expectedUpdated);
            expect(result).toEqual(expectedUpdated);
        });

        it('should throw error for empty design ID', async () => {
            await expect(service.updateDesign('', { name: 'Updated' }, userId)).rejects.toMatchObject({
                message: 'Design ID is required',
                status: 400,
            });

            expect(mockDesignRepo.getByIdAndUserId).not.toHaveBeenCalled();
        });

        it('should throw error when design not found', async () => {
            mockDesignRepo.getByIdAndUserId.mockResolvedValue(null);

            await expect(service.updateDesign(designId, { name: 'Updated' }, userId)).rejects.toMatchObject({
                message: 'Design not found',
                status: 404,
            });

            expect(mockDesignRepo.update).not.toHaveBeenCalled();
        });

        it('should handle partial updates', async () => {
            const updates = { description: 'Updated description only' };
            const expectedUpdated = { ...existingDesign, ...updates };

            mockDesignRepo.getByIdAndUserId.mockResolvedValue(existingDesign);
            mockDesignRepo.update.mockResolvedValue(undefined);

            const result = await service.updateDesign(designId, updates, userId);

            expect(result).toEqual(expectedUpdated);
            expect(result.name).toBe(existingDesign.name); // unchanged
            expect(result.description).toBe(updates.description); // updated
        });

        it('toggles favourite', async () => {
            mockDesignRepo.getByIdAndUserId.mockResolvedValue({ ...existingDesign, favourite: false });
            mockDesignRepo.update.mockResolvedValue(undefined);

            const result = await service.updateDesign(designId, { favourite: true }, userId);

            expect(result.favourite).toBe(true);
        });

        it('delegates to setTotalQuantity when totalQuantity is provided, as a direct correction not production', async () => {
            const existingWithQuantity = { ...existingDesign, totalQuantity: 2 };
            mockDesignRepo.getByIdAndUserId.mockResolvedValue(existingWithQuantity);
            mockDesignRepo.update.mockResolvedValue(undefined);

            const result = await service.updateDesign(designId, { totalQuantity: 9 }, userId);

            expect(result.totalQuantity).toBe(9);
            expect(mockDesignRepo.update).toHaveBeenCalledWith(designId, expect.objectContaining({ totalQuantity: 9 }));
            expect(mockMaterialRepo.update).not.toHaveBeenCalled();
        });
    });

    describe('setTotalQuantity', () => {
        const designId = 'design-123';
        const userId = 'user-123';

        const baseDesign: Design = {
            id: designId,
            userId,
            name: 'Existing Design',
            description: '',
            timeRequired: '30',
            totalMaterialCosts: 15.0,
            sellingPrice: 25.0,
            imageIds: [],
            materials: [],
            dateAdded: new Date('2025-01-01'),
            totalQuantity: 2,
        };

        it('sets totalQuantity directly without touching material stock', async () => {
            mockDesignRepo.getByIdAndUserId.mockResolvedValue(baseDesign);
            mockDesignRepo.update.mockResolvedValue(undefined);

            const result = await service.setTotalQuantity(designId, 15, userId);

            expect(result.totalQuantity).toBe(15);
            expect(mockDesignRepo.update).toHaveBeenCalledWith(designId, { ...baseDesign, totalQuantity: 15 });
            expect(mockMaterialRepo.update).not.toHaveBeenCalled();
        });

        it('sets a specific variant totalQuantity and recomputes the design-level total as the sum', async () => {
            const designWithVariants: Design = {
                ...baseDesign,
                totalQuantity: 5,
                variants: [
                    {
                        id: 'v-1',
                        optionIds: [],
                        name: 'Red',
                        totalQuantity: 2,
                        totalMaterialCosts: 5,
                        sellingPrice: 10,
                    },
                    {
                        id: 'v-2',
                        optionIds: [],
                        name: 'Blue',
                        totalQuantity: 3,
                        totalMaterialCosts: 5,
                        sellingPrice: 10,
                    },
                ],
            };

            mockDesignRepo.getByIdAndUserId.mockResolvedValue(designWithVariants);
            mockDesignRepo.update.mockResolvedValue(undefined);

            const result = await service.setTotalQuantity(designId, 8, userId, 'v-1');

            expect(result.variants?.find((v) => v.id === 'v-1')?.totalQuantity).toBe(8);
            expect(result.variants?.find((v) => v.id === 'v-2')?.totalQuantity).toBe(3);
            expect(result.totalQuantity).toBe(11); // 8 + 3
        });

        it('throws 404 when the variant does not exist on the design', async () => {
            mockDesignRepo.getByIdAndUserId.mockResolvedValue(baseDesign);

            await expect(service.setTotalQuantity(designId, 5, userId, 'missing-variant')).rejects.toMatchObject({
                status: 404,
            });
            expect(mockDesignRepo.update).not.toHaveBeenCalled();
        });

        it('throws 404 when the design does not exist', async () => {
            mockDesignRepo.getByIdAndUserId.mockResolvedValue(null);

            await expect(service.setTotalQuantity(designId, 5, userId)).rejects.toMatchObject({ status: 404 });
        });
    });

    describe('editDesignProperties — maker docs', () => {
        it('merges kept + newly uploaded diagram image ids and updates makingNotes', async () => {
            const existing: Design = {
                id: 'design-1',
                userId: 'user-1',
                name: 'Existing',
                description: 'desc',
                timeRequired: '01:00',
                materials: [],
                imageIds: ['product-1'],
                diagramImageIds: ['old-diagram-1', 'old-diagram-2'],
                makingNotes: 'Old notes',
                sellingPrice: 20,
                totalMaterialCosts: 10,
                dateAdded: new Date(),
                totalQuantity: 0,
            };

            mockDesignRepo.getByIdAndUserId.mockResolvedValue(existing);
            mockIdGenerator.generate.mockReturnValueOnce('new-diagram-1');
            mockImageService.uploadImage.mockResolvedValue(undefined);

            const result = await service.editDesignProperties(
                'design-1',
                { makingNotes: 'Updated notes' },
                [],
                ['product-1'],
                [{ buffer: Buffer.from('diagram'), contentType: 'image/png' }],
                ['old-diagram-1'],
                'user-1'
            );

            expect(result.diagramImageIds).toEqual(['old-diagram-1', 'new-diagram-1']);
            expect(result.makingNotes).toBe('Updated notes');
            expect(result.imageIds).toEqual(['product-1']);
        });

        it('leaves diagramImageIds and makingNotes unchanged when not part of the update', async () => {
            const existing: Design = {
                id: 'design-1',
                userId: 'user-1',
                name: 'Existing',
                description: 'desc',
                timeRequired: '01:00',
                materials: [],
                imageIds: ['product-1'],
                diagramImageIds: ['old-diagram-1'],
                makingNotes: 'Keep me',
                sellingPrice: 20,
                totalMaterialCosts: 10,
                dateAdded: new Date(),
                totalQuantity: 0,
            };

            mockDesignRepo.getByIdAndUserId.mockResolvedValue(existing);

            const result = await service.editDesignProperties(
                'design-1',
                { name: 'Renamed' },
                [],
                ['product-1'],
                [],
                ['old-diagram-1'],
                'user-1'
            );

            expect(result.diagramImageIds).toEqual(['old-diagram-1']);
            expect(result.makingNotes).toBe('Keep me');
        });
    });

    describe('editDesignProperties — making time', () => {
        it('drops the suggested prices when the making time is cleared to 00:00, keeping the selling prices', async () => {
            const existing: Design = {
                id: 'design-1',
                userId: 'user-1',
                name: 'Existing',
                description: 'desc',
                timeRequired: '01:00',
                materials: [],
                imageIds: [],
                diagramImageIds: [],
                makingNotes: '',
                sellingPrice: 20,
                suggestedPrice: 22,
                totalMaterialCosts: 10,
                dateAdded: new Date(),
                totalQuantity: 0,
            };

            mockDesignRepo.getByIdAndUserId.mockResolvedValue(existing);

            const result = await service.editDesignProperties(
                'design-1',
                { timeRequired: '00:00' },
                [],
                [],
                [],
                [],
                'user-1'
            );

            expect(result.timeRequired).toBe('00:00');
            expect(result.sellingPrice).toBe(20);
            expect(result).not.toHaveProperty('suggestedPrice');
            expect(mockDesignRepo.update.mock.calls.at(-1)![1]).not.toHaveProperty('suggestedPrice');
        });
    });

    describe('editDesignProperties — selling price', () => {
        const unlinked: Design = {
            id: 'design-1',
            userId: 'user-1',
            name: 'Existing',
            description: 'desc',
            timeRequired: '01:00',
            materials: [],
            imageIds: [],
            sellingPrice: 20,
            suggestedPrice: 22,
            totalMaterialCosts: 10,
            dateAdded: new Date(),
            totalQuantity: 0,
        };

        const linked: Design = {
            ...unlinked,
            sellingPrice: 6,
            etsy: { listingId: 1, state: 'active', lastPushedAt: null, listingPrice: 6 },
        };

        const edit = (existing: Design, updates: Parameters<DesignService['editDesignProperties']>[1]) => {
            mockDesignRepo.getByIdAndUserId.mockResolvedValue(existing);

            return service.editDesignProperties('design-1', updates, [], [], [], [], 'user-1');
        };

        it('sets the selling price by hand on a design that is not linked, leaving the suggested price to the formula', async () => {
            const result = await edit(unlinked, { sellingPrice: 25, suggestedPrice: 30 });

            expect(result).toMatchObject({ sellingPrice: 25, suggestedPrice: 30 });
        });

        it('keeps the Etsy listing price as the selling price of a linked design', async () => {
            const result = await edit(linked, { sellingPrice: 25, suggestedPrice: 30 });

            expect(result).toMatchObject({ sellingPrice: 6, suggestedPrice: 30 });
        });

        it('keeps the selling price when an edit does not send one', async () => {
            const result = await edit(unlinked, { name: 'Renamed' });

            expect(result.sellingPrice).toBe(20);
        });

        it('keeps a variant selling price across an edit that recomputes its suggested price and stock', async () => {
            const variant = { id: 'v1', optionIds: ['o1'], name: 'Gold', totalMaterialCosts: 2 };

            const existing = {
                ...linked,
                variants: [{ ...variant, totalQuantity: 4, sellingPrice: 7 }],
            };

            const result = await edit(existing, {
                variants: [{ ...variant, id: 'new-id', totalQuantity: 0, sellingPrice: 99, suggestedPrice: 17.5 }],
            });

            expect(result.variants).toEqual([
                { ...variant, id: 'new-id', totalQuantity: 4, sellingPrice: 7, suggestedPrice: 17.5 },
            ]);
        });

        it('takes a hand-set variant selling price on a design that is not linked', async () => {
            const variant = { id: 'v1', optionIds: ['o1'], name: 'Gold', totalMaterialCosts: 2 };
            const existing = { ...unlinked, variants: [{ ...variant, totalQuantity: 4, sellingPrice: 7 }] };

            const result = await edit(existing, { variants: [{ ...variant, totalQuantity: 0, sellingPrice: 9 }] });

            expect(result.variants![0]).toMatchObject({ sellingPrice: 9, totalQuantity: 4 });
        });
    });

    describe('reviewShortName', () => {
        const stored = {
            id: 'design-1',
            userId: 'user-1',
            name: 'Silver Hoops, Gift for Her',
            imageIds: ['img-1'],
            materials: [],
        } as unknown as Design;

        it('renames the design and marks the suggestion settled', async () => {
            mockDesignRepo.getByIdAndUserId.mockResolvedValue(stored);

            const result = await service.reviewShortName('design-1', 'user-1', '  Silver Hoops ');

            expect(result.name).toBe('Silver Hoops');
            expect(result.shortNameReviewed).toBe(true);
            expect(result.imageIds).toEqual(['img-1']);
            expect(mockDesignRepo.update).toHaveBeenCalledWith('design-1', result);
        });

        it('keeps the name when none is given, and still marks the suggestion settled', async () => {
            mockDesignRepo.getByIdAndUserId.mockResolvedValue(stored);

            const result = await service.reviewShortName('design-1', 'user-1');

            expect(result.name).toBe('Silver Hoops, Gift for Her');
            expect(result.shortNameReviewed).toBe(true);
        });

        it('refuses a blank name and changes nothing', async () => {
            mockDesignRepo.getByIdAndUserId.mockResolvedValue(stored);

            await expect(service.reviewShortName('design-1', 'user-1', '   ')).rejects.toMatchObject({ status: 400 });
            expect(mockDesignRepo.update).not.toHaveBeenCalled();
        });
    });

    describe('deleteDesign', () => {
        const designId = 'design-123';
        const userId = 'user-123';

        const existingDesign: Design = {
            id: designId,
            userId: 'user-123',
            name: 'Design to Delete',
            description: 'Will be deleted',
            timeRequired: '30',
            totalMaterialCosts: 15.0,
            sellingPrice: 25.0,
            imageIds: ['image-123'],
            materials: [],
            dateAdded: new Date('2025-01-01'),
        };

        it('should delete design successfully with userId', async () => {
            mockDesignRepo.getByIdAndUserId.mockResolvedValue(existingDesign);
            mockDesignRepo.delete.mockResolvedValue(undefined);

            await service.deleteDesign(designId, userId);

            expect(mockDesignRepo.getByIdAndUserId).toHaveBeenCalledWith(designId, userId);
            expect(mockDesignRepo.delete).toHaveBeenCalledWith(designId);
        });

        it('should delete design successfully', async () => {
            mockDesignRepo.getByIdAndUserId.mockResolvedValue(existingDesign);
            mockDesignRepo.delete.mockResolvedValue(undefined);

            await service.deleteDesign(designId, userId);

            expect(mockDesignRepo.getByIdAndUserId).toHaveBeenCalledWith(designId, userId);
            expect(mockDesignRepo.delete).toHaveBeenCalledWith(designId);
        });

        it('should throw error for empty design ID', async () => {
            await expect(service.deleteDesign('', userId)).rejects.toMatchObject({
                message: 'Design ID is required',
                status: 400,
            });

            expect(mockDesignRepo.getByIdAndUserId).not.toHaveBeenCalled();
        });

        it('should throw error when design not found', async () => {
            mockDesignRepo.getByIdAndUserId.mockResolvedValue(null);

            await expect(service.deleteDesign(designId, userId)).rejects.toMatchObject({
                message: 'Design not found',
                status: 404,
            });

            expect(mockDesignRepo.delete).not.toHaveBeenCalled();
        });

        it('should propagate repository delete errors', async () => {
            mockDesignRepo.getByIdAndUserId.mockResolvedValue(existingDesign);
            mockDesignRepo.delete.mockRejectedValue(new Error('Delete failed'));

            await expect(service.deleteDesign(designId, userId)).rejects.toThrow('Delete failed');

            expect(mockDesignRepo.delete).toHaveBeenCalledWith(designId);
        });
    });

    describe('error handling and edge cases', () => {
        it('should handle undefined values gracefully', async () => {
            await expect(service.getDesign(undefined as any, 'user-123')).rejects.toMatchObject({
                message: 'Design ID is required',
                status: 400,
            });

            await expect(service.updateDesign(undefined as any, {}, 'user-123')).rejects.toMatchObject({
                message: 'Design ID is required',
                status: 400,
            });

            await expect(service.deleteDesign(undefined as any, 'user-123')).rejects.toMatchObject({
                message: 'Design ID is required',
                status: 400,
            });
        });

        it('should handle repository connection failures', async () => {
            const connectionError = new Error('Database unavailable');

            mockDesignRepo.getByIdAndUserId.mockRejectedValue(connectionError);
            await expect(service.getDesign('design-1', 'user-123')).rejects.toThrow('Database unavailable');

            mockDesignRepo.getByIdAndUserId.mockRejectedValue(connectionError);
            await expect(service.updateDesign('design-1', {}, 'user-123')).rejects.toThrow('Database unavailable');

            mockDesignRepo.getByIdAndUserId.mockRejectedValue(connectionError);
            await expect(service.deleteDesign('design-1', 'user-123')).rejects.toThrow('Database unavailable');
        });
    });

    describe('produceDesigns', () => {
        const designId = 'design-123';
        const userId = 'user-123';

        const wireMaterial: Wire = {
            id: 'wire-mat-1',
            userId,
            name: 'Gold Wire',
            brand: 'WireCo',
            purchaseUrl: 'https://example.com/wire',
            type: MaterialType.WIRE,
            dateAdded: new Date('2025-01-01').toISOString(),
            diameter: 0.8,
            wireType: WIRE_TYPE.FULL,
            metalType: METAL_TYPE.GOLD,
            lengthPerPack: 5,
            pricePerPack: 10,
            totalLength: 5,
            pricePerMeter: 2,
        };

        const chainMaterial: Chain = {
            id: 'chain-mat-1',
            userId,
            name: 'Silver Chain',
            brand: 'ChainCo',
            purchaseUrl: 'https://example.com/chain',
            type: MaterialType.CHAIN,
            dateAdded: new Date('2025-01-01').toISOString(),
            diameter: 1.0,
            wireType: WIRE_TYPE.FILLED,
            metalType: METAL_TYPE.SILVER,
            lengthPerPack: 5,
            pricePerPack: 8,
            totalLength: 5,
            pricePerMeter: 1.6,
        };

        const makeDesign = (material: RequiredMaterial): Design => ({
            id: designId,
            userId,
            name: 'Test Design',
            description: 'desc',
            timeRequired: '30',
            totalMaterialCosts: 5,
            sellingPrice: 20,
            imageIds: ['img-1'],
            materials: [material],
            dateAdded: new Date('2025-01-01'),
            totalQuantity: 0,
        });

        it('should deduct 0.2m from wire stock when required length is 20cm', async () => {
            const requiredWire = { ...wireMaterial, requiredLength: 20 };
            mockDesignRepo.getByIdAndUserId.mockResolvedValue(makeDesign(requiredWire as unknown as RequiredMaterial));
            mockMaterialRepo.getByIdAndUserId.mockResolvedValue(wireMaterial);
            mockMaterialRepo.update.mockResolvedValue(undefined);
            mockDesignRepo.update.mockResolvedValue(undefined);

            await service.produceDesigns(designId, 1, userId);

            expect(mockMaterialRepo.update).toHaveBeenCalledWith(
                wireMaterial.id,
                expect.objectContaining({ totalLength: 4.8 })
            );
        });

        it('should apply quantity multiplier after cm-to-m conversion for wire', async () => {
            // 20 cm × 3 = 60 cm = 0.6 m → 5 - 0.6 = 4.4 m remaining
            const requiredWire = { ...wireMaterial, requiredLength: 20 };
            mockDesignRepo.getByIdAndUserId.mockResolvedValue(makeDesign(requiredWire as unknown as RequiredMaterial));
            mockMaterialRepo.getByIdAndUserId.mockResolvedValue(wireMaterial);
            mockMaterialRepo.update.mockResolvedValue(undefined);
            mockDesignRepo.update.mockResolvedValue(undefined);

            await service.produceDesigns(designId, 3, userId);

            expect(mockMaterialRepo.update).toHaveBeenCalledWith(
                wireMaterial.id,
                expect.objectContaining({ totalLength: 4.4 })
            );
        });

        it('should deduct 0.2m from chain stock when required length is 20cm', async () => {
            const requiredChain = { ...chainMaterial, requiredLength: 20 };
            mockDesignRepo.getByIdAndUserId.mockResolvedValue(makeDesign(requiredChain as unknown as RequiredMaterial));
            mockMaterialRepo.getByIdAndUserId.mockResolvedValue(chainMaterial);
            mockMaterialRepo.update.mockResolvedValue(undefined);
            mockDesignRepo.update.mockResolvedValue(undefined);

            await service.produceDesigns(designId, 1, userId);

            expect(mockMaterialRepo.update).toHaveBeenCalledWith(
                chainMaterial.id,
                expect.objectContaining({ totalLength: 4.8 })
            );
        });

        it('should not throw when required length in metres is within stock', async () => {
            // 300 cm = 3 m, stock = 5 m → should succeed
            const requiredWire = { ...wireMaterial, requiredLength: 300 };
            mockDesignRepo.getByIdAndUserId.mockResolvedValue(makeDesign(requiredWire as unknown as RequiredMaterial));
            mockMaterialRepo.getByIdAndUserId.mockResolvedValue(wireMaterial);
            mockMaterialRepo.update.mockResolvedValue(undefined);
            mockDesignRepo.update.mockResolvedValue(undefined);

            await expect(service.produceDesigns(designId, 1, userId)).resolves.toBeDefined();
        });

        it('should throw insufficient stock when required length in metres exceeds stock', async () => {
            // 600 cm = 6 m, stock = 5 m → should throw
            const requiredWire = { ...wireMaterial, requiredLength: 600 };
            mockDesignRepo.getByIdAndUserId.mockResolvedValue(makeDesign(requiredWire as unknown as RequiredMaterial));
            mockMaterialRepo.getByIdAndUserId.mockResolvedValue(wireMaterial);

            await expect(service.produceDesigns(designId, 1, userId)).rejects.toMatchObject({
                message: expect.stringContaining('Insufficient stock'),
                status: 400,
            });
        });
    });

    describe('domain event logging', () => {
        it('logs design.created with entityId and userId when addDesign succeeds', async () => {
            const designId = 'design-new';
            const userId = 'user-event';
            mockIdGenerator.generate.mockReturnValueOnce(designId);
            mockDesignRepo.insert.mockResolvedValue(undefined);

            await service.addDesign(
                {
                    name: 'Test',
                    description: '',
                    timeRequired: '30',
                    totalMaterialCosts: 0,
                    sellingPrice: 0,
                    materials: [] as unknown as UploadDesign['materials'],
                    lowStockThreshold: 0,
                    designType: 'necklace' as const,
                } as unknown as UploadDesign,
                [],
                [],
                [],
                [],
                userId
            );

            expect(mockLogger.info).toHaveBeenCalledWith('design.created', {
                event: 'design.created',
                entityId: designId,
                userId,
            });
        });

        it('logs design.deleted when deleteDesign succeeds', async () => {
            const designId = 'design-del';
            const userId = 'user-event';
            mockDesignRepo.getByIdAndUserId.mockResolvedValue({ id: designId, userId } as Design);
            mockDesignRepo.delete.mockResolvedValue(undefined);

            await service.deleteDesign(designId, userId);

            expect(mockLogger.info).toHaveBeenCalledWith('design.deleted', {
                event: 'design.deleted',
                entityId: designId,
                userId,
            });
        });
    });
});
