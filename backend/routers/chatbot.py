"""AI-powered forensic & case assistant routes."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from auth import get_current_user
from chatbot import ask_chatbot, get_chatbot_status
from database import get_db
from models import ChatHistory, User
from schemas import (
    ChatbotAskRequest,
    ChatbotAskResponse,
    ChatbotHistoryItem,
    ChatbotHistoryResponse,
    ChatbotStatusResponse,
    MessageResponse,
)

router = APIRouter(prefix="/api/chatbot", tags=["Chatbot"])


@router.get(
    "/status",
    response_model=ChatbotStatusResponse,
    summary="Check whether OpenAI API is configured for the AI assistant",
)
def chatbot_status() -> ChatbotStatusResponse:
    return ChatbotStatusResponse(**get_chatbot_status())


@router.post(
    "/ask",
    response_model=ChatbotAskResponse,
    summary="Ask the AI assistant about authorized cases, evidence, or any general question",
)
def ask_assistant(
    payload: ChatbotAskRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ChatbotAskResponse:
    result = ask_chatbot(
        db,
        user=current_user,
        question=payload.question,
        evidence_id=payload.evidence_id,
        case_id=payload.case_id,
    )
    return ChatbotAskResponse(**result)


@router.get(
    "/history",
    response_model=ChatbotHistoryResponse,
    summary="Retrieve the authenticated user's persisted chat history",
)
def read_chat_history(
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=200),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ChatbotHistoryResponse:
    base_query = db.query(ChatHistory).filter(ChatHistory.user_id == current_user.id)
    total = base_query.count()
    rows = (
        base_query.order_by(ChatHistory.created_at.desc(), ChatHistory.id.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )
    return ChatbotHistoryResponse(
        total=total,
        skip=skip,
        limit=limit,
        items=[ChatbotHistoryItem.model_validate(row) for row in rows],
    )


@router.delete(
    "/history",
    response_model=MessageResponse,
    summary="Clear the authenticated user's own chat history",
)
def clear_chat_history(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MessageResponse:
    deleted = (
        db.query(ChatHistory)
        .filter(ChatHistory.user_id == current_user.id)
        .delete(synchronize_session=False)
    )
    db.commit()
    return MessageResponse(message=f"Cleared {deleted} chat message(s).")
