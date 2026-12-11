import { NextFunction, Request, Response } from 'express';
import * as transactionService from '../services/transaction.service';
import {
  CreateTransactionInput,
  CustomerTransactionsQuery,
  ListTransactionsQuery,
} from '../validators/transaction.validator';

export async function ingestTransaction(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await transactionService.ingestTransaction(
      req.body as CreateTransactionInput
    );
    res.status(201).json({
      success: true,
      message: 'Transaction ingested and evaluated',
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function listTransactions(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await transactionService.listTransactions(
      req.query as unknown as ListTransactionsQuery
    );
    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function getTransactionById(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const transaction = await transactionService.getTransactionById(
      String(req.params.id)
    );
    res.status(200).json({
      success: true,
      data: { transaction },
    });
  } catch (error) {
    next(error);
  }
}

export async function getCustomerTransactions(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await transactionService.getCustomerTransactions(
      String(req.params.id),
      req.query as unknown as CustomerTransactionsQuery
    );
    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}
