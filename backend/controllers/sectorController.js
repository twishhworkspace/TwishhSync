const xss = require('xss');
const prisma = require('../db');

const getSectors = async (req, res) => {
  try {
    const where = req.user.role === 'SUPER_ADMIN' && !req.user.companyId ? {} : { companyId: req.user.companyId };
    const sectors = await prisma.sector.findMany({
      where,
      include: {
        _count: {
          select: { employees: true }
        }
      }
    });

    const formattedSectors = sectors.map((s) => ({
      ...s,
      employeeCount: s._count.employees
    }));

    res.json(formattedSectors);
  } catch (err) {
    console.error('Get Sectors Error:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
};

const createSector = async (req, res) => {
  const cleanName = req.body?.name ? xss(String(req.body.name).trim()) : '';
  if (!cleanName) return res.status(400).json({ error: 'Sector name is required' });
  if (!req.user.companyId) return res.status(400).json({ error: 'Company context required' });

  try {
    const existing = await prisma.sector.findUnique({
      where: {
        name_companyId: {
          name: cleanName,
          companyId: req.user.companyId
        }
      }
    });

    if (existing) {
      return res.status(400).json({ error: 'Sector already exists in this company' });
    }

    const sector = await prisma.sector.create({
      data: {
        name: cleanName,
        companyId: req.user.companyId
      }
    });

    res.status(201).json(sector);
  } catch (err) {
    console.error('Create Sector Error:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
};

const deleteSector = async (req, res) => {
  const { id } = req.params;

  try {
    const sector = await prisma.sector.findFirst({
      where: { id, companyId: req.user.companyId }
    });

    if (!sector) return res.status(404).json({ error: 'Sector not found' });

    await prisma.user.updateMany({
      where: { sectorId: id, companyId: req.user.companyId },
      data: { sectorId: null }
    });

    await prisma.sector.delete({ where: { id } });
    res.json({ message: 'Sector deleted successfully' });
  } catch (err) {
    console.error('Delete Sector Error:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
};

const updateSector = async (req, res) => {
  const { id } = req.params;
  const cleanName = req.body?.name ? xss(String(req.body.name).trim()) : '';
  if (!cleanName) return res.status(400).json({ error: 'Sector name is required' });

  try {
    const sector = await prisma.sector.findFirst({
      where: { id, companyId: req.user.companyId }
    });
    if (!sector) return res.status(404).json({ error: 'Sector not found' });

    const updated = await prisma.sector.update({
      where: { id },
      data: { name: cleanName }
    });

    res.json(updated);
  } catch (err) {
    if (err.code === 'P2002') {
      return res.status(400).json({ error: 'Sector already exists in this company' });
    }
    console.error('Update Sector Error:', err);
    res.status(500).json({ error: 'Failed to update sector' });
  }
};

module.exports = { getSectors, createSector, deleteSector, updateSector };
