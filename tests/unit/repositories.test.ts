import { describe, it, expect, beforeEach } from 'vitest'
import { RepositoryService } from '../../server/services/repositoryService'
import { AuthService } from '../../server/services/authService'
import { dbStore } from '../../server/utils/mockStore'
import { AuthorizationError, ConflictError } from '../../lib/errors/AppError'

describe('Unit Test: Repositories System & Privacy Isolation', () => {
  const adminId = 'a0000000-0000-0000-0000-000000000001'
  const creatorId = 'u0000000-0000-0000-0000-000000000001'
  const strangerId = 'u9999999-9999-9999-9999-999999999999'

  beforeEach(() => {
    // Add stranger user profile if not present
    if (!dbStore.profiles.has(strangerId)) {
      dbStore.profiles.set(strangerId, {
        id: strangerId,
        email: 'stranger@platform.example',
        username: 'stranger',
        display_name: 'Stranger User',
        avatar_url: null,
        role: 'USER',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      })
    }
  })

  it('allows owner to create a repository with public or private visibility', async () => {
    const repo = await RepositoryService.createRepository(
      {
        name: 'Private Security Icons',
        description: 'Internal security assets',
        visibility: 'PRIVATE'
      },
      creatorId,
      'USER'
    )

    expect(repo).toBeDefined()
    expect(repo.name).toBe('Private Security Icons')
    expect(repo.visibility).toBe('PRIVATE')
    expect(repo.owner_id).toBe(creatorId)
  })

  it('PRIVACY: stranger CANNOT access a private repository', async () => {
    // Creator creates a private repository
    const privateRepo = await RepositoryService.createRepository(
      {
        name: 'Secret Experiments',
        visibility: 'PRIVATE'
      },
      creatorId,
      'USER'
    )

    // Stranger attempts to fetch the private repository
    await expect(
      RepositoryService.getRepositoryById(privateRepo.id, strangerId, 'USER')
    ).rejects.toThrow(AuthorizationError)
  })

  it('PRIVACY: anonymous guest CANNOT access a private repository', async () => {
    const privateRepo = await RepositoryService.createRepository(
      {
        name: 'Top Secret Font Stash',
        visibility: 'PRIVATE'
      },
      creatorId,
      'USER'
    )

    await expect(
      RepositoryService.getRepositoryById(privateRepo.id, null, null)
    ).rejects.toThrow(AuthorizationError)
  })

  it('PRIVACY: owner CAN access their own private repository', async () => {
    const privateRepo = await RepositoryService.createRepository(
      {
        name: 'My Personal Vault',
        visibility: 'PRIVATE'
      },
      creatorId,
      'USER'
    )

    const fetched = await RepositoryService.getRepositoryById(privateRepo.id, creatorId, 'USER')
    expect(fetched.id).toBe(privateRepo.id)
    expect(fetched.visibility).toBe('PRIVATE')
  })

  it('ADMIN: administrator can access any private repository for governance', async () => {
    const privateRepo = await RepositoryService.createRepository(
      {
        name: 'Governed Vault',
        visibility: 'PRIVATE'
      },
      creatorId,
      'USER'
    )

    const fetched = await RepositoryService.getRepositoryById(privateRepo.id, adminId, 'ADMIN')
    expect(fetched.id).toBe(privateRepo.id)
  })

  it('allows adding and removing items in repository', async () => {
    const repo = await RepositoryService.createRepository(
      {
        name: 'Mixed Pack',
        visibility: 'PUBLIC'
      },
      creatorId,
      'USER'
    )

    // Add shopping cart icon
    const item = await RepositoryService.addItemToRepository(
      repo.id,
      'ASSET',
      'a2000000-0000-0000-0000-000000000001',
      creatorId,
      'USER'
    )
    expect(item).toBeDefined()
    expect(item.item_type).toBe('ASSET')

    // Fetch repository and check enriched items
    const details = await RepositoryService.getRepositoryById(repo.id, null, null)
    expect(details.assets?.length).toBeGreaterThanOrEqual(1)

    // Remove item
    const removed = await RepositoryService.removeItemFromRepository(
      repo.id,
      'ASSET',
      'a2000000-0000-0000-0000-000000000001',
      creatorId,
      'USER'
    )
    expect(removed).toBe(true)
  })

  it('enforces owner allow_download permission for public repository visitors', async () => {
    const repo = await RepositoryService.createRepository(
      {
        name: 'Preview Only Showcase',
        visibility: 'PUBLIC',
        allow_download: false
      },
      creatorId,
      'USER'
    )

    expect(repo.allow_download).toBe(false)

    await RepositoryService.addItemToRepository(
      repo.id,
      'ASSET',
      'a2000000-0000-0000-0000-000000000001',
      creatorId,
      'USER'
    )

    // Visitor can view repository metadata, but can_download is false
    const visitorView = await RepositoryService.getRepositoryById(repo.id, strangerId, 'USER')
    expect(visitorView.can_download).toBe(false)

    // Owner still has can_download = true
    const ownerView = await RepositoryService.getRepositoryById(repo.id, creatorId, 'USER')
    expect(ownerView.can_download).toBe(true)

    // Visitor download attempt must be rejected
    await expect(
      RepositoryService.assertCanDownload(
        repo.id,
        'ASSET',
        'a2000000-0000-0000-0000-000000000001',
        strangerId,
        'USER'
      )
    ).rejects.toThrow(AuthorizationError)

    // Owner download attempt succeeds
    const ownerAccess = await RepositoryService.assertCanDownload(
      repo.id,
      'ASSET',
      'a2000000-0000-0000-0000-000000000001',
      creatorId,
      'USER'
    )
    expect(ownerAccess.isOwner).toBe(true)

    // Owner toggles allow_download to true -> visitor can now download
    const updated = await RepositoryService.updateRepository(
      repo.id,
      { allow_download: true },
      creatorId,
      'USER'
    )
    expect(updated.allow_download).toBe(true)

    const visitorAfterToggle = await RepositoryService.assertCanDownload(
      repo.id,
      'ASSET',
      'a2000000-0000-0000-0000-000000000001',
      strangerId,
      'USER'
    )
    expect(visitorAfterToggle.repo.allow_download).toBe(true)
  })

  it('supports creating multiple Arabic-named repositories without empty slug collisions', async () => {
    const first = await RepositoryService.createRepository(
      { name: 'حزمة الهوية البصرية', visibility: 'PUBLIC' },
      creatorId,
      'USER'
    )
    const second = await RepositoryService.createRepository(
      { name: 'أيقونات التطبيقات العربية', visibility: 'PUBLIC' },
      creatorId,
      'USER'
    )
    const sameName = await RepositoryService.createRepository(
      { name: 'حزمة الهوية البصرية', visibility: 'PRIVATE' },
      creatorId,
      'USER'
    )

    expect(first.slug).toBe('حزمة-الهوية-البصرية')
    expect(second.slug).toBe('أيقونات-التطبيقات-العربية')
    expect(sameName.slug).toBe('حزمة-الهوية-البصرية-2')
  })

  it('rejects duplicate or invalid explicit repository slugs', async () => {
    await RepositoryService.createRepository(
      { name: 'Explicit Repo', slug: 'explicit-slug-1', visibility: 'PUBLIC' },
      creatorId,
      'USER'
    )

    await expect(
      RepositoryService.createRepository(
        { name: 'Duplicate Explicit', slug: 'explicit-slug-1', visibility: 'PUBLIC' },
        creatorId,
        'USER'
      )
    ).rejects.toThrow(/explicit-slug-1/)

    await expect(
      RepositoryService.createRepository(
        { name: 'Valid Name', slug: '!!!', visibility: 'PUBLIC' },
        creatorId,
        'USER'
      )
    ).rejects.toThrow(/slug/i)
  })
})
