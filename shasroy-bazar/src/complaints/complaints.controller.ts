
import {
  Controller,
  Post,
  Get,
  Patch,
  Body,
  Req,
  UseGuards,
  Param,
  ParseIntPipe,
} from '@nestjs/common';

import { ApiBearerAuth, ApiTags, ApiBody } from '@nestjs/swagger';

import { ComplaintsService } from './complaints.service.js';
import { CreateComplaintDto } from './dto/create-complaint.dto.js';
import { UpdateComplaintStatusDto } from './dto/update-complaint-status.dto.js';

import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import { Roles } from '../common/decorators/roles.decorator.js';

@ApiTags('Complaints')
@ApiBearerAuth('JWT-auth')
@Controller('complaints')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ComplaintsController {
  constructor(
    private readonly complaintsService: ComplaintsService,
  ) {}

  // Customer or merchant: Submit a complaint
  @Post()
  @Roles('user', 'merchant')
  @ApiBody({
    schema: {
      example: {
        category: 'ORDER',
        subject: 'Order pickup issue',
        description:
          'I visited the merchant location, but my order was not available for pickup.',
        relatedEntityType: 'ORDER',
        relatedEntityId: 1,
      },
    },
  })
  createComplaint(
    @Body() dto: CreateComplaintDto,
    @Req() req: any,
  ) {
    const userId =
      req.user.accountType === 'user'
        ? req.user.userId
        : undefined;

    const merchantId =
      req.user.accountType === 'merchant'
        ? req.user.merchantId
        : undefined;

    return this.complaintsService.createComplaint(
      dto,
      userId,
      merchantId,
    );
  }

  // Customer or merchant: View own complaints
  @Get('my-complaints')
  @Roles('user', 'merchant')
  getMyComplaints(@Req() req: any) {
    const userId =
      req.user.accountType === 'user'
        ? req.user.userId
        : undefined;

    const merchantId =
      req.user.accountType === 'merchant'
        ? req.user.merchantId
        : undefined;

    return this.complaintsService.getMyComplaints(
      userId,
      merchantId,
    );
  }

  // Customer or merchant: View one of their own complaints
  @Get('my-complaints/:id')
  @Roles('user', 'merchant')
  getMyComplaintById(
    @Param('id', ParseIntPipe) complaintId: number,
    @Req() req: any,
  ) {
    const userId =
      req.user.accountType === 'user'
        ? req.user.userId
        : undefined;

    const merchantId =
      req.user.accountType === 'merchant'
        ? req.user.merchantId
        : undefined;

    return this.complaintsService.getMyComplaintById(
      complaintId,
      userId,
      merchantId,
    );
  }

  // Admin: View all complaints
  @Get('admin/all')
  @Roles('admin')
  getAllComplaints() {
    return this.complaintsService.getAllComplaints();
  }

  // Admin: View individual complaint
  @Get('admin/:id')
  @Roles('admin')
  getAdminComplaintById(
    @Param('id', ParseIntPipe) complaintId: number,
  ) {
    return this.complaintsService.getAdminComplaintById(
      complaintId,
    );
  }

  // Admin: Assign complaint to the logged-in administrator
  @Patch('admin/:id/assign')
  @Roles('admin')
  assignComplaint(
    @Param('id', ParseIntPipe) complaintId: number,
    @Req() req: any,
  ) {
    return this.complaintsService.assignComplaint(
      complaintId,
      req.user.adminId,
    );
  }

  // Admin: Update complaint status
  @Patch('admin/:id/status')
  @Roles('admin')
  @ApiBody({
    schema: {
      example: {
        status: 'IN_PROGRESS',
        resolutionNotes: 'We are reviewing the complaint.',
      },
    },
  })
  updateComplaintStatus(
    @Param('id', ParseIntPipe) complaintId: number,
    @Body() dto: UpdateComplaintStatusDto,
    @Req() req: any,
  ) {
    return this.complaintsService.updateComplaintStatus(
      complaintId,
      req.user.adminId,
      dto,
    );
  }
}
